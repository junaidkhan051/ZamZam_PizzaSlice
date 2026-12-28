import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Review } from '../models/Review.js';
import { MenuItem } from '../models/MenuItem.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = express.Router();

const createReviewSchema = z.object({
  menuItemId: z.string().trim().min(2).max(60),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(400).optional().default(''),
}).strict();

router.get('/summary', async (_req, res, next) => {
  try {
    const agg = await Review.aggregate([
      { $match: { isApproved: true } },
      {
        $group: {
          _id: '$menuItemId',
          avgRating: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);
    const summary = Object.fromEntries(
      agg.map((r) => [r._id, { avgRating: Number(r.avgRating.toFixed(1)), count: r.count }])
    );
    res.json({ summary });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const filter = { isApproved: true };
    if (typeof req.query.menuItemId === 'string' && req.query.menuItemId.trim()) {
      filter.menuItemId = req.query.menuItemId.trim();
    }
    const reviews = await Review.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ count: reviews.length, reviews });
  } catch (err) {
    next(err);
  }
});

router.get('/admin', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 }).limit(200).lean();
    res.json({ count: reviews.length, reviews });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = createReviewSchema.parse(req.body);
    const exists = await MenuItem.exists({ id: parsed.menuItemId });
    if (!exists) return res.status(404).json({ error: 'Menu item not found.' });

    const review = await Review.findOneAndUpdate(
      { userId: req.user._id, menuItemId: parsed.menuItemId },
      {
        userId: req.user._id,
        userName: req.user.name,
        menuItemId: parsed.menuItemId,
        rating: parsed.rating,
        comment: parsed.comment,
        isApproved: true,
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.status(201).json({ review });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/moderate', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Review not found.' });
    const { isApproved } = z.object({ isApproved: z.boolean() }).strict().parse(req.body);
    const review = await Review.findByIdAndUpdate(req.params.id, { isApproved }, { new: true });
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    return res.json({ review });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Review not found.' });
    const deleted = await Review.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Review not found.' });
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

export default router;

