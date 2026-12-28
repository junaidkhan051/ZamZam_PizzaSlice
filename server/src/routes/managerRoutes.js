import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { BudgetSettings } from '../models/BudgetSettings.js';
import { EXPENSE_CATEGORIES, Expense } from '../models/Expense.js';
import { MenuItem } from '../models/MenuItem.js';
import { ORDER_STATUSES, Order } from '../models/Order.js';
import { Promo } from '../models/Promo.js';
import { User } from '../models/User.js';
import { LoyaltyTransaction } from '../models/LoyaltyTransaction.js';
import { Notification } from '../models/Notification.js';
import { STAFF_ROLES, STAFF_SHIFTS, STAFF_STATUSES, StaffMember } from '../models/StaffMember.js';
import { requireAuth, requireStaff } from '../middleware/auth.js';
import { distanceKm } from '../utils/restaurant.js';
import { serializeOrder } from './orderRoutes.js';

const router = express.Router();
router.use(requireAuth, requireStaff);

const statusSchema = z.object({ status: z.enum(ORDER_STATUSES) }).strict();
const progressByStatus = { confirmed: 20, preparing: 40, baking: 60, on_the_way: 80, delivered: 100, cancelled: 0 };
const etaByStatus = { confirmed: 25, preparing: 20, baking: 15, on_the_way: 8, delivered: 0, cancelled: 0 };
const allowedTransitions = {
  confirmed: ['preparing', 'cancelled'],
  preparing: ['baking', 'cancelled'],
  baking: ['on_the_way', 'cancelled'],
  on_the_way: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const expenseSchema = z.object({
  title: z.string().trim().min(2).max(140),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().min(1).max(10000000),
  date: z.string().optional(),
  paymentMethod: z.enum(['cash', 'bank', 'card', 'other']).optional().default('cash'),
  notes: z.string().trim().max(300).optional().default(''),
}).strict();

const staffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  role: z.enum(STAFF_ROLES),
  phone: z.string().trim().max(24).optional().default(''),
  shift: z.enum(STAFF_SHIFTS).optional().default('full_day'),
  monthlySalary: z.number().min(0).max(1000000),
  status: z.enum(STAFF_STATUSES).optional().default('active'),
  notes: z.string().trim().max(300).optional().default(''),
}).strict();

const budgetSchema = z.object({
  dailyBudget: z.number().min(0).max(10000000),
  weeklyBudget: z.number().min(0).max(50000000),
  monthlyBudget: z.number().min(0).max(200000000),
}).strict();

const inventoryPatchSchema = z.object({
  stockQuantity: z.number().int().min(0).max(100000).optional(),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
  isAvailable: z.boolean().optional(),
}).strict();

function getPeriodStarts() {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const startOfWeek = new Date(startOfDay);
  startOfWeek.setDate(startOfWeek.getDate() - 6);

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  return { now, startOfDay, startOfWeek, startOfMonth };
}

async function getOrCreateBudget() {
  let doc = await BudgetSettings.findOne({ key: 'restaurant_budget' }).lean();
  if (!doc) {
    doc = await BudgetSettings.create({ key: 'restaurant_budget' });
    doc = doc.toObject();
  }
  return doc;
}

function enrichOrderOrigin(order) {
  const base = serializeOrder(order);
  let distanceFromRestaurantKm = null;
  if (
    base.liveCoordinates &&
    Number.isFinite(base.liveCoordinates.lat) &&
    Number.isFinite(base.liveCoordinates.lng)
  ) {
    distanceFromRestaurantKm = Number(
      distanceKm(
        env.restaurant.latitude,
        env.restaurant.longitude,
        base.liveCoordinates.lat,
        base.liveCoordinates.lng
      ).toFixed(2)
    );
  }
  return {
    ...base,
    originSummary: {
      channel: base.orderType === 'pickup' ? 'Self Pickup Counter' : 'Delivery Order',
      area: base.nearbyLandmark || base.deliveryAddress,
      distanceFromRestaurantKm,
      hasLiveGps: Boolean(base.liveCoordinates?.isGpsLive),
    },
  };
}

router.get('/overview', async (_req, res, next) => {
  try {
    const { startOfDay, startOfWeek, startOfMonth } = getPeriodStarts();
    const earliest = startOfMonth < startOfWeek ? startOfMonth : startOfWeek;

    const [
      ordersRecent,
      expensesRecent,
      expenseByCategoryMonth,
      menuItems,
      staffMembers,
      budget,
      allOrderCount,
      activeOrderCount,
    ] = await Promise.all([
      Order.find({ createdAt: { $gte: earliest } })
        .select('total status orderType deliveryAddress nearbyLandmark createdAt')
        .lean(),
      Expense.find({ date: { $gte: earliest } })
        .select('amount category date')
        .lean(),
      Expense.aggregate([
        { $match: { date: { $gte: startOfMonth } } },
        { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      MenuItem.find().select('isAvailable stockQuantity lowStockThreshold category').lean(),
      StaffMember.find().select('role status monthlySalary').lean(),
      getOrCreateBudget(),
      Order.countDocuments(),
      Order.countDocuments({ status: { $in: ['confirmed', 'preparing', 'baking', 'on_the_way'] } }),
    ]);

    const summarizeOrders = (since) => {
      const subset = ordersRecent.filter((o) => new Date(o.createdAt) >= since);
      const valid = subset.filter((o) => o.status !== 'cancelled');
      const revenue = valid.reduce((sum, o) => sum + (o.total || 0), 0);
      const deliveredRevenue = valid
        .filter((o) => o.status === 'delivered')
        .reduce((sum, o) => sum + (o.total || 0), 0);
      return {
        orders: subset.length,
        validOrders: valid.length,
        cancelledOrders: subset.length - valid.length,
        revenue,
        deliveredRevenue,
        averageOrderValue: valid.length > 0 ? Math.round(revenue / valid.length) : 0,
        deliveryOrders: valid.filter((o) => o.orderType === 'delivery').length,
        pickupOrders: valid.filter((o) => o.orderType === 'pickup').length,
      };
    };

    const summarizeExpenses = (since) =>
      expensesRecent
        .filter((e) => new Date(e.date) >= since)
        .reduce((sum, e) => sum + (e.amount || 0), 0);

    const dailySales = summarizeOrders(startOfDay);
    const weeklySales = summarizeOrders(startOfWeek);
    const monthlySales = summarizeOrders(startOfMonth);

    const dailyExpenses = summarizeExpenses(startOfDay);
    const weeklyExpenses = summarizeExpenses(startOfWeek);
    const monthlyExpenses = summarizeExpenses(startOfMonth);

    // 7-day daily trend
    const dailyTrend = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dayStart = new Date(startOfDay);
      dayStart.setDate(dayStart.getDate() - i);
      const dayEnd = new Date(dayStart);
      dayEnd.setDate(dayEnd.getDate() + 1);

      const dayOrders = ordersRecent.filter((o) => {
        const d = new Date(o.createdAt);
        return d >= dayStart && d < dayEnd && o.status !== 'cancelled';
      });
      const dayExp = expensesRecent
        .filter((e) => {
          const d = new Date(e.date);
          return d >= dayStart && d < dayEnd;
        })
        .reduce((sum, e) => sum + (e.amount || 0), 0);

      dailyTrend.push({
        date: dayStart.toISOString().slice(0, 10),
        label: dayStart.toLocaleDateString('en-PK', { weekday: 'short', month: 'short', day: 'numeric' }),
        orders: dayOrders.length,
        sales: dayOrders.reduce((sum, o) => sum + (o.total || 0), 0),
        expenses: dayExp,
      });
    }

    const totalItems = menuItems.length;
    const availableItems = menuItems.filter((m) => m.isAvailable && (m.stockQuantity ?? 50) > 0).length;
    const outOfStockItems = menuItems.filter((m) => !m.isAvailable || (m.stockQuantity ?? 50) <= 0).length;
    const lowStockItems = menuItems.filter((m) => {
      const qty = m.stockQuantity ?? 50;
      const threshold = m.lowStockThreshold ?? 10;
      return qty > 0 && qty <= threshold;
    }).length;
    const totalRemainingUnits = menuItems.reduce((sum, m) => sum + (m.stockQuantity ?? 50), 0);

    const activeStaff = staffMembers.filter((s) => s.status === 'active');
    const totalMonthlyPayroll = activeStaff.reduce((sum, s) => sum + (s.monthlySalary || 0), 0);

    res.json({
      sales: {
        daily: dailySales,
        weekly: weeklySales,
        monthly: monthlySales,
        allTimeOrders: allOrderCount,
        activeOrders: activeOrderCount,
        dailyTrend,
      },
      expenses: {
        daily: dailyExpenses,
        weekly: weeklyExpenses,
        monthly: monthlyExpenses,
        byCategoryMonth: expenseByCategoryMonth.map((c) => ({
          category: c._id,
          total: c.total,
          count: c.count,
        })),
      },
      profit: {
        daily: dailySales.revenue - dailyExpenses,
        weekly: weeklySales.revenue - weeklyExpenses,
        monthly: monthlySales.revenue - monthlyExpenses,
      },
      budget: {
        dailyBudget: budget.dailyBudget,
        weeklyBudget: budget.weeklyBudget,
        monthlyBudget: budget.monthlyBudget,
        dailyRemaining: budget.dailyBudget - dailyExpenses,
        weeklyRemaining: budget.weeklyBudget - weeklyExpenses,
        monthlyRemaining: budget.monthlyBudget - monthlyExpenses,
      },
      inventory: {
        totalItems,
        availableItems,
        outOfStockItems,
        lowStockItems,
        totalRemainingUnits,
      },
      staff: {
        totalStaff: staffMembers.length,
        activeStaff: activeStaff.length,
        onLeaveStaff: staffMembers.filter((s) => s.status === 'on_leave').length,
        totalMonthlyPayroll,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const filter = {};
    if (typeof req.query.status === 'string' && ORDER_STATUSES.includes(req.query.status)) filter.status = req.query.status;
    if (typeof req.query.orderType === 'string' && ['delivery', 'pickup'].includes(req.query.orderType)) {
      filter.orderType = req.query.orderType;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { orderNumber: { $regex: escaped, $options: 'i' } },
        { customerName: { $regex: escaped, $options: 'i' } },
        { contactNumber: { $regex: escaped, $options: 'i' } },
        { deliveryAddress: { $regex: escaped, $options: 'i' } },
        { nearbyLandmark: { $regex: escaped, $options: 'i' } },
      ];
    }
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Order.countDocuments(filter),
    ]);
    res.json({ count: orders.length, total, page, limit, orders: orders.map(enrichOrderOrigin) });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Order not found.' });
    const { status } = statusSchema.parse(req.body);
    const existing = await Order.findById(req.params.id).select('status voucherCode');
    if (!existing) return res.status(404).json({ error: 'Order not found.' });
    if (existing.status === status) {
      const order = await Order.findById(req.params.id);
      return res.json({ order: enrichOrderOrigin(order) });
    }
    if (!allowedTransitions[existing.status].includes(status)) {
      return res.status(400).json({ error: `Order cannot move from ${existing.status} to ${status}.` });
    }
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, status: existing.status },
      {
        $set: { status, progressPercent: progressByStatus[status], estimatedDeliveryMinutes: etaByStatus[status] },
        $push: {
          statusHistory: {
            status,
            changedBy: req.user._id,
            changedAt: new Date(),
            note: `Updated by ${req.user.role}`,
          },
        },
      },
      { new: true, runValidators: true }
    );
    if (!order) return res.status(409).json({ error: 'Order status changed by another user. Refresh and try again.' });
    if (status === 'cancelled' && order.voucherCode) {
      await Promo.updateOne({ code: order.voucherCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    }
    if (status === 'delivered') {
      const earned = Math.floor((order.total || 0) / 100);
      if (earned > 0) {
        await User.updateOne({ _id: order.customerId }, { $inc: { loyaltyPoints: earned } });
        await LoyaltyTransaction.create({
          userId: order.customerId,
          type: 'earn',
          points: earned,
          orderId: order._id,
          orderNumber: order.orderNumber,
          description: `Earned ${earned} pts from delivered order ${order.orderNumber}`,
        }).catch(() => undefined);
      }
    }
    await Notification.create({
      userId: order.customerId,
      recipientRole: 'customer',
      title: `Order ${order.orderNumber} Updated`,
      message: `Your order status is now ${status.replace('_', ' ')}.`,
      type: 'order',
    }).catch(() => undefined);
    return res.json({ order: enrichOrderOrigin(order) });
  } catch (err) {
    return next(err);
  }
});

router.get('/inventory', async (_req, res, next) => {
  try {
    const items = await MenuItem.find()
      .select('id name urduName category price isAvailable stockQuantity lowStockThreshold')
      .sort({ category: 1, name: 1 })
      .limit(300)
      .lean();
    res.json({ count: items.length, items });
  } catch (err) {
    next(err);
  }
});

router.patch('/inventory/:id', async (req, res, next) => {
  try {
    const parsed = inventoryPatchSchema.parse(req.body);
    const updates = { ...parsed };
    if (typeof parsed.stockQuantity === 'number' && parsed.isAvailable === undefined) {
      updates.isAvailable = parsed.stockQuantity > 0;
    }
    const item = await MenuItem.findOneAndUpdate({ id: req.params.id }, updates, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ error: 'Menu item not found.' });
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

router.get('/expenses', async (req, res, next) => {
  try {
    const filter = {};
    if (typeof req.query.category === 'string' && EXPENSE_CATEGORIES.includes(req.query.category)) {
      filter.category = req.query.category;
    }
    const expenses = await Expense.find(filter).sort({ date: -1, createdAt: -1 }).limit(200).lean();
    res.json({ count: expenses.length, expenses });
  } catch (err) {
    next(err);
  }
});

router.post('/expenses', async (req, res, next) => {
  try {
    const parsed = expenseSchema.parse(req.body);
    const dateValue = parsed.date ? new Date(parsed.date) : new Date();
    if (Number.isNaN(dateValue.getTime())) {
      return res.status(400).json({ error: 'Invalid expense date.' });
    }
    const expense = await Expense.create({
      ...parsed,
      date: dateValue,
      recordedBy: req.user._id,
    });
    return res.status(201).json({ expense });
  } catch (err) {
    return next(err);
  }
});

router.delete('/expenses/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Expense not found.' });
    const deleted = await Expense.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Expense not found.' });
    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

router.get('/staff', async (_req, res, next) => {
  try {
    const staff = await StaffMember.find().sort({ status: 1, role: 1, name: 1 }).limit(200).lean();
    res.json({ count: staff.length, staff });
  } catch (err) {
    next(err);
  }
});

router.post('/staff', async (req, res, next) => {
  try {
    const parsed = staffSchema.parse(req.body);
    const member = await StaffMember.create(parsed);
    return res.status(201).json({ member });
  } catch (err) {
    return next(err);
  }
});

router.patch('/staff/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Staff member not found.' });
    const parsed = staffSchema.partial().parse(req.body);
    const member = await StaffMember.findByIdAndUpdate(req.params.id, parsed, { new: true, runValidators: true });
    if (!member) return res.status(404).json({ error: 'Staff member not found.' });
    return res.json({ member });
  } catch (err) {
    return next(err);
  }
});

router.delete('/staff/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Staff member not found.' });
    const deleted = await StaffMember.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Staff member not found.' });
    return res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

router.get('/budget', async (_req, res, next) => {
  try {
    const budget = await getOrCreateBudget();
    res.json({ budget });
  } catch (err) {
    next(err);
  }
});

router.put('/budget', async (req, res, next) => {
  try {
    const parsed = budgetSchema.parse(req.body);
    const budget = await BudgetSettings.findOneAndUpdate(
      { key: 'restaurant_budget' },
      { ...parsed, updatedBy: req.user._id },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.json({ budget });
  } catch (err) {
    next(err);
  }
});

export default router;

