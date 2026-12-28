import express from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { BudgetSettings } from '../models/BudgetSettings.js';
import { Expense } from '../models/Expense.js';
import { MenuItem } from '../models/MenuItem.js';
import { Order } from '../models/Order.js';
import { Promo } from '../models/Promo.js';
import { StaffMember } from '../models/StaffMember.js';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import {
  buildSmartCustomerReply,
  buildSmartManagerInsights,
  callExternalLLM,
  getActiveAiProvider,
  pickMenuRecommendations,
} from '../utils/aiEngine.js';

const router = express.Router();
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: 'ai' });

const customerChatSchema = z.object({
  message: z.string().trim().min(1).max(600),
  language: z.enum(['en', 'ur']).optional().default('en'),
}).strict();

const managerInsightsSchema = z.object({
  question: z.string().trim().max(600).optional().default(''),
}).strict();

router.get('/status', (_req, res) => {
  res.json({
    provider: getActiveAiProvider(),
    geminiConfigured: Boolean(env.ai.geminiApiKey),
    openaiConfigured: Boolean(env.ai.openaiApiKey),
  });
});

router.post('/assistant', aiLimiter, async (req, res, next) => {
  try {
    const { message, language } = customerChatSchema.parse(req.body);
    const [menuItems, promos] = await Promise.all([
      MenuItem.find({ isAvailable: true })
        .select('id name urduName description price category image fallbackCategory isSpicy isVegetarian isBestseller customizable customizationType availableSizes dealItems')
        .lean(),
      Promo.find({ isActive: true }).select('code description minSubtotal discountPercent freeDelivery').lean(),
    ]);

    const recommendedItems = pickMenuRecommendations(message, menuItems);

    if (getActiveAiProvider() !== 'built-in') {
      const compactMenu = menuItems.slice(0, 45).map((m) => `${m.name} (${m.category}, Rs.${m.price}${m.isSpicy ? ', spicy' : ''}${m.isVegetarian ? ', veg' : ''})`).join('; ');
      const compactPromos = promos.map((p) => `${p.code}: ${p.description}`).join('; ');
      const systemPrompt = [
        `You are the helpful AI food assistant for ${env.restaurant.name} in ${env.restaurant.location}.`,
        `Opening hours: ${env.restaurant.openingHours}. Delivery radius: ${env.restaurant.deliveryRadiusKm} km.`,
        `Reply concisely in ${language === 'ur' ? 'Urdu' : 'English'} using only real menu items and prices below.`,
        `Active Promos: ${compactPromos || 'None'}.`,
        `Menu: ${compactMenu}.`,
      ].join('\n');

      const llm = await callExternalLLM({ systemPrompt, userPrompt: message, maxTokens: 320 });
      if (llm) {
        return res.json({ reply: llm.text, recommendedItems, provider: llm.provider });
      }
    }

    const fallback = buildSmartCustomerReply({ message, language, menuItems, promos });
    return res.json({
      reply: fallback.reply,
      recommendedItems: fallback.recommendedItems,
      provider: 'built-in-smart-menu',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/manager-insights', requireAuth, requireStaff, aiLimiter, async (req, res, next) => {
  try {
    const { question } = managerInsightsSchema.parse(req.body || {});
    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const startOfWeek = new Date(startOfDay);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const earliest = startOfMonth < startOfWeek ? startOfMonth : startOfWeek;

    const [ordersRecent, expensesRecent, menuItems, staffMembers, budgetDoc] = await Promise.all([
      Order.find({ createdAt: { $gte: earliest } }).select('total status orderType createdAt').lean(),
      Expense.find({ date: { $gte: earliest } }).select('amount category date').lean(),
      MenuItem.find().select('name isAvailable stockQuantity lowStockThreshold').lean(),
      StaffMember.find().select('status monthlySalary').lean(),
      BudgetSettings.findOne({ key: 'restaurant_budget' }).lean(),
    ]);

    const budget = budgetDoc || { dailyBudget: 15000, weeklyBudget: 90000, monthlyBudget: 350000 };
    const calcSales = (since) => {
      const valid = ordersRecent.filter((o) => new Date(o.createdAt) >= since && o.status !== 'cancelled');
      return {
        validOrders: valid.length,
        revenue: valid.reduce((s, o) => s + (o.total || 0), 0),
      };
    };
    const calcExp = (since) =>
      expensesRecent.filter((e) => new Date(e.date) >= since).reduce((s, e) => s + (e.amount || 0), 0);

    const dailySales = calcSales(startOfDay);
    const weeklySales = calcSales(startOfWeek);
    const monthlySales = calcSales(startOfMonth);
    const dailyExp = calcExp(startOfDay);
    const weeklyExp = calcExp(startOfWeek);
    const monthlyExp = calcExp(startOfMonth);

    const lowStockList = menuItems.filter((m) => {
      const qty = m.stockQuantity ?? 50;
      const th = m.lowStockThreshold ?? 10;
      return qty > 0 && qty <= th;
    });

    const snapshot = {
      sales: { daily: dailySales, weekly: weeklySales, monthly: monthlySales },
      expenses: { daily: dailyExp, weekly: weeklyExp, monthly: monthlyExp },
      profit: {
        daily: dailySales.revenue - dailyExp,
        weekly: weeklySales.revenue - weeklyExp,
        monthly: monthlySales.revenue - monthlyExp,
      },
      budget,
      inventory: {
        totalItems: menuItems.length,
        availableItems: menuItems.filter((m) => m.isAvailable && (m.stockQuantity ?? 50) > 0).length,
        outOfStockItems: menuItems.filter((m) => !m.isAvailable || (m.stockQuantity ?? 50) <= 0).length,
        lowStockItems: lowStockList.length,
        lowStockNames: lowStockList.map((m) => m.name),
        totalRemainingUnits: menuItems.reduce((s, m) => s + (m.stockQuantity ?? 50), 0),
      },
      staff: {
        totalStaff: staffMembers.length,
        activeStaff: staffMembers.filter((s) => s.status === 'active').length,
        totalMonthlyPayroll: staffMembers.filter((s) => s.status === 'active').reduce((s, m) => s + (m.monthlySalary || 0), 0),
      },
    };

    const smart = buildSmartManagerInsights({ question, snapshot });

    if (getActiveAiProvider() !== 'built-in') {
      const systemPrompt = [
        `You are an AI restaurant operations & finance analyst for ${env.restaurant.name}.`,
        `Use the live JSON metrics below to give concise, actionable advice in plain English (currency: PKR).`,
        `Metrics: ${JSON.stringify(snapshot)}`,
      ].join('\n');
      const llm = await callExternalLLM({
        systemPrompt,
        userPrompt: question || 'Give me an executive summary of today/week/month sales, expenses, budget, inventory, and top 3 action items.',
        maxTokens: 420,
      });
      if (llm) {
        return res.json({
          answer: llm.text,
          alerts: smart.alerts,
          recommendations: smart.recommendations,
          provider: llm.provider,
          snapshot,
        });
      }
    }

    return res.json({
      answer: smart.answer,
      alerts: smart.alerts,
      recommendations: smart.recommendations,
      provider: 'built-in-operations-analyst',
      snapshot,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

