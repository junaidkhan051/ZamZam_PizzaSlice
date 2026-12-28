import express from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const isStaff = ['admin', 'manager'].includes(req.user.role);
    const orFilter = [{ userId: req.user._id }, { recipientRole: 'all' }];
    if (isStaff) orFilter.push({ recipientRole: 'staff' });

    const notifications = await Notification.find({ $or: orFilter })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ unreadCount, notifications });
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req, res, next) => {
  try {
    const isStaff = ['admin', 'manager'].includes(req.user.role);
    const orFilter = [{ userId: req.user._id }, { recipientRole: 'all' }];
    if (isStaff) orFilter.push({ recipientRole: 'staff' });

    await Notification.updateMany({ $or: orFilter, isRead: false }, { $set: { isRead: true } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Notification not found.' });
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { isRead: true },
      { new: true }
    );
    if (!notification) return res.status(404).json({ error: 'Notification not found.' });
    return res.json({ notification });
  } catch (err) {
    return next(err);
  }
});

export default router;

