import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Category } from '../models/Category.js';
import { MENU_CATEGORIES, MenuItem } from '../models/MenuItem.js';
import { ORDER_STATUSES, Order } from '../models/Order.js';
import { Promo } from '../models/Promo.js';
import { User } from '../models/User.js';
import { LoyaltyTransaction } from '../models/LoyaltyTransaction.js';
import { Notification } from '../models/Notification.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { serializeOrder } from './orderRoutes.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);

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

const sizeSchema = z.object({
  id: z.enum(['small', 'medium', 'large', 'xlarge']),
  label: z.string().trim().min(1).max(60),
  urduLabel: z.string().trim().max(80).optional(),
  description: z.string().trim().max(120).optional(),
  price: z.number().min(1).max(100000),
}).strict();

const menuItemSchema = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9_-]+$/).min(2).max(60),
  name: z.string().trim().min(1).max(100),
  urduName: z.string().trim().max(120).optional(),
  description: z.string().trim().min(1).max(400),
  urduDescription: z.string().trim().max(400).optional(),
  price: z.number().min(1).max(100000),
  category: z.enum(MENU_CATEGORIES),
  image: z.string().trim().min(1).max(500),
  fallbackCategory: z.enum(['pizza','slices','burger','shawarma','fries','pasta','chicken','drink','dessert']).optional(),
  isSpicy: z.boolean().optional(),
  isVegetarian: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  isFeaturedDeal: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  stockQuantity: z.number().int().min(0).max(100000).optional(),
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
  dealItems: z.array(z.string().trim().max(100)).max(12).optional(),
  customizable: z.boolean().optional(),
  customizationType: z.enum(['pizza','burger','shawarma','standard']).optional(),
  availableSizes: z.array(sizeSchema).max(6).optional(),
}).strict();

const promoSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]+$/).min(3).max(24),
  discountPercent: z.number().min(0).max(90),
  freeDelivery: z.boolean(),
  minSubtotal: z.number().min(0).max(500000),
  maxDiscount: z.number().min(0).max(500000).nullable().optional(),
  description: z.string().trim().min(1).max(160),
  isActive: z.boolean(),
  startsAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  perUserLimit: z.number().int().min(1).nullable().optional(),
}).strict();

const categorySchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]+$/).min(2).max(40),
  name: z.string().trim().min(1).max(60),
  urduName: z.string().trim().min(1).max(80),
  icon: z.string().trim().min(1).max(8),
  description: z.string().trim().min(1).max(240),
  sortOrder: z.number().int().min(0).max(100),
}).strict();

router.get('/summary', async (_req, res, next) => {
  try {
    const [catalogCount, activePromos, categories, orderStats] = await Promise.all([
      MenuItem.countDocuments(),
      Promo.find({ isActive: true }).select('code').lean(),
      MenuItem.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Order.aggregate([
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            activeOrders: { $sum: { $cond: [{ $in: ['$status', ['confirmed','preparing','baking','on_the_way']] }, 1, 0] } },
            deliveredRevenue: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, '$total', 0] } },
            grossNonCancelled: { $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$total', 0] } },
          },
        },
      ]),
    ]);
    const stats = orderStats[0] || { totalOrders: 0, activeOrders: 0, deliveredRevenue: 0, grossNonCancelled: 0 };
    res.json({
      adminVerified: true,
      catalogCount,
      activePromos: activePromos.map((promo) => promo.code),
      categories: Object.fromEntries(categories.map((item) => [item._id, item.count])),
      orders: stats,
      architecture: {
        activeDatabase: 'MongoDB',
        liveApi: 'Express + JWT httpOnly cookie',
        frontend: 'React + Vite',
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
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { orderNumber: { $regex: escaped, $options: 'i' } },
        { customerName: { $regex: escaped, $options: 'i' } },
        { contactNumber: { $regex: escaped, $options: 'i' } },
        { customerEmail: { $regex: escaped, $options: 'i' } },
      ];
    }
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Order.countDocuments(filter),
    ]);
    res.json({ count: orders.length, total, page, limit, orders: orders.map(serializeOrder) });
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
      return res.json({ order: serializeOrder(order) });
    }
    if (!allowedTransitions[existing.status].includes(status)) {
      return res.status(400).json({ error: `Order cannot move from ${existing.status} to ${status}.` });
    }
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, status: existing.status },
      {
        $set: { status, progressPercent: progressByStatus[status], estimatedDeliveryMinutes: etaByStatus[status] },
        $push: { statusHistory: { status, changedBy: req.user._id, changedAt: new Date(), note: 'Updated by admin' } },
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
    return res.json({ order: serializeOrder(order) });
  } catch (err) {
    return next(err);
  }
});

router.get('/menu', async (_req, res, next) => {
  try {
    const items = await MenuItem.find().sort({ category: 1, name: 1 }).limit(300).lean();
    res.json({ count: items.length, items });
  } catch (err) { next(err); }
});

router.post('/menu', async (req, res, next) => {
  try {
    const parsed = menuItemSchema.parse(req.body);
    const item = await MenuItem.findOneAndUpdate({ id: parsed.id }, parsed, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    res.status(201).json({ item });
  } catch (err) { next(err); }
});

router.patch('/menu/:id', async (req, res, next) => {
  try {
    const parsed = menuItemSchema.partial().extend({ id: z.string().trim().regex(/^[a-zA-Z0-9_-]+$/).min(2).max(60).optional() }).strict().parse(req.body);
    const { id: _ignoredId, ...updates } = parsed;
    const item = await MenuItem.findOneAndUpdate({ id: req.params.id }, updates, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ error: 'Menu item not found.' });
    return res.json({ item });
  } catch (err) { return next(err); }
});

router.delete('/menu/:id', async (req, res, next) => {
  try {
    const item = await MenuItem.findOneAndDelete({ id: req.params.id });
    if (!item) return res.status(404).json({ error: 'Menu item not found.' });
    return res.json({ deleted: true, id: item.id });
  } catch (err) { return next(err); }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1 }).lean();
    res.json({ count: categories.length, categories });
  } catch (err) { next(err); }
});

router.post('/categories', async (req, res, next) => {
  try {
    const parsed = categorySchema.parse(req.body);
    const category = await Category.findOneAndUpdate({ id: parsed.id }, parsed, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    res.status(201).json({ category });
  } catch (err) { next(err); }
});

router.get('/promos', async (_req, res, next) => {
  try {
    const promos = await Promo.find().sort({ code: 1 }).limit(100).lean();
    res.json({ count: promos.length, promos });
  } catch (err) { next(err); }
});

router.post('/promos', async (req, res, next) => {
  try {
    const parsed = promoSchema.parse(req.body);
    const code = parsed.code.trim().toUpperCase();
    const promo = await Promo.findOneAndUpdate(
      { code },
      { ...parsed, code, startsAt: parsed.startsAt || null, expiresAt: parsed.expiresAt || null },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ promo });
  } catch (err) { next(err); }
});

router.delete('/promos/:code', async (req, res, next) => {
  try {
    const promo = await Promo.findOneAndDelete({ code: req.params.code.trim().toUpperCase() });
    if (!promo) return res.status(404).json({ error: 'Promo code not found.' });
    return res.json({ deleted: true, code: promo.code });
  } catch (err) { return next(err); }
});

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  role: z.enum(['customer', 'manager', 'admin']),
  phone: z.string().trim().max(24).optional().default(''),
}).strict();

const updateUserSchema = z.object({
  role: z.enum(['customer', 'manager', 'admin']).optional(),
  isActive: z.boolean().optional(),
}).strict();

router.get('/users', async (_req, res, next) => {
  try {
    const users = await User.find()
      .select('name email role phone isActive createdAt updatedAt')
      .sort({ role: 1, createdAt: -1 })
      .limit(200)
      .lean();
    res.json({
      count: users.length,
      users: users.map((u) => ({ ...u, id: u._id.toString() })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const parsed = createUserSchema.parse(req.body);
    const email = parsed.email.toLowerCase();
    const existing = await User.findOne({ email }).select('_id');
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });
    const passwordHash = await bcrypt.hash(parsed.password, 12);
    const user = await User.create({
      name: parsed.name,
      email,
      passwordHash,
      role: parsed.role,
      phone: parsed.phone,
    });
    return res.status(201).json({ user: user.toPublicJSON() });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'User not found.' });
    const parsed = updateUserSchema.parse(req.body);
    if (req.params.id === req.user._id.toString()) {
      if (parsed.isActive === false) return res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
      if (parsed.role && parsed.role !== 'admin') return res.status(400).json({ error: 'You cannot demote your own admin account.' });
    }
    const updateOps = { ...parsed };
    if (parsed.role !== undefined || parsed.isActive === false) {
      updateOps.$inc = { tokenVersion: 1 };
    }
    const { $inc, ...setFields } = updateOps;
    const queryUpdate = $inc ? { $set: setFields, $inc } : { $set: setFields };
    const user = await User.findByIdAndUpdate(req.params.id, queryUpdate, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user: { ...user.toPublicJSON(), isActive: user.isActive } });
  } catch (err) {
    return next(err);
  }
});

export default router;
