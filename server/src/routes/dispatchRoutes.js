import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Order } from '../models/Order.js';
import { StaffMember } from '../models/StaffMember.js';
import { Notification } from '../models/Notification.js';
import { requireAuth, requireStaff } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireStaff);

const assignSchema = z.object({
  riderId: z.string().min(1),
  markOnTheWay: z.boolean().optional().default(true),
}).strict();

router.get('/', async (_req, res, next) => {
  try {
    const [riders, activeDeliveries, completedByRider] = await Promise.all([
      StaffMember.find({ role: 'rider', status: 'active' }).sort({ name: 1 }).lean(),
      Order.find({
        orderType: 'delivery',
        status: { $in: ['confirmed', 'preparing', 'baking', 'on_the_way'] },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.aggregate([
        { $match: { assignedRiderId: { $ne: null }, status: 'delivered' } },
        { $group: { _id: '$assignedRiderId', count: { $sum: 1 } } },
      ]),
    ]);

    const deliveredMap = Object.fromEntries(completedByRider.map((c) => [c._id.toString(), c.count]));
    res.json({
      riders: riders.map((r) => ({
        ...r,
        deliveredCount: deliveredMap[r._id.toString()] || 0,
      })),
      orders: activeDeliveries.map((o) => ({ ...o, id: o._id.toString() })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:orderId/assign', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.orderId)) return res.status(404).json({ error: 'Order not found.' });
    const { riderId, markOnTheWay } = assignSchema.parse(req.body);
    if (!mongoose.isValidObjectId(riderId)) return res.status(404).json({ error: 'Rider not found.' });

    const rider = await StaffMember.findOne({ _id: riderId, role: 'rider' }).lean();
    if (!rider) return res.status(404).json({ error: 'Active rider not found.' });

    const existing = await Order.findById(req.params.orderId);
    if (!existing) return res.status(404).json({ error: 'Order not found.' });
    if (existing.orderType !== 'delivery') return res.status(400).json({ error: 'Only delivery orders can be assigned to a rider.' });

    const updates = {
      assignedRiderId: rider._id,
      assignedRiderName: rider.name,
      assignedRiderPhone: rider.phone || '',
    };

    const pushHistory = [];
    if (markOnTheWay && ['confirmed', 'preparing', 'baking'].includes(existing.status)) {
      updates.status = 'on_the_way';
      updates.progressPercent = 80;
      updates.estimatedDeliveryMinutes = 10;
      pushHistory.push({
        status: 'on_the_way',
        changedBy: req.user._id,
        changedAt: new Date(),
        note: `Dispatched with rider ${rider.name}`,
      });
    }

    const updateQuery = pushHistory.length
      ? { $set: updates, $push: { statusHistory: { $each: pushHistory } } }
      : { $set: updates };

    const order = await Order.findByIdAndUpdate(req.params.orderId, updateQuery, { new: true });

    await Notification.create({
      userId: existing.customerId,
      recipientRole: 'customer',
      title: `Rider Assigned (${existing.orderNumber})`,
      message: `${rider.name} is on the way with your order.`,
      type: 'order',
    }).catch(() => undefined);

    return res.json({ order: { ...order.toObject(), id: order._id.toString() } });
  } catch (err) {
    return next(err);
  }
});

export default router;

