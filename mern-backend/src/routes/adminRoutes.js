import express from 'express';
import { z } from 'zod';
import { MenuItem } from '../models/MenuItem.js';
import { Order } from '../models/Order.js';
import { Promo } from '../models/Promo.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);

const statusSchema = z.object({
  status: z.enum(['confirmed', 'preparing', 'baking', 'on_the_way', 'delivered', 'cancelled']),
});

const progressByStatus = {
  confirmed: 20,
  preparing: 40,
  baking: 60,
  on_the_way: 80,
  delivered: 100,
  cancelled: 0,
};

router.get('/orders', async (_req, res, next) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ count: orders.length, orders });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id', async (req, res, next) => {
  try {
    const { status } = statusSchema.parse(req.body);
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status, progressPercent: progressByStatus[status] },
      { new: true }
    );
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

router.post('/menu', async (req, res, next) => {
  try {
    const item = await MenuItem.create(req.body);
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
});

router.patch('/menu/:id', async (req, res, next) => {
  try {
    const item = await MenuItem.findOneAndUpdate({ id: req.params.id }, req.body, { new: true, runValidators: true });
    if (!item) return res.status(404).json({ error: 'Menu item not found.' });
    return res.json({ item });
  } catch (err) {
    return next(err);
  }
});

router.delete('/menu/:id', async (req, res, next) => {
  try {
    await MenuItem.findOneAndDelete({ id: req.params.id });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

router.post('/promos', async (req, res, next) => {
  try {
    const promo = await Promo.findOneAndUpdate(
      { code: String(req.body.code || '').trim().toUpperCase() },
      { ...req.body, code: String(req.body.code || '').trim().toUpperCase() },
      { new: true, upsert: true, runValidators: true }
    );
    res.status(201).json({ promo });
  } catch (err) {
    next(err);
  }
});

export default router;
