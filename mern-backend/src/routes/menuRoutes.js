import express from 'express';
import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';

const router = express.Router();

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1 }).lean();
    res.json({ count: categories.length, categories });
  } catch (err) {
    next(err);
  }
});

router.get('/menu', async (req, res, next) => {
  try {
    const filter = { isAvailable: true };
    if (typeof req.query.category === 'string' && req.query.category !== 'all') {
      filter.category = req.query.category.trim().toLowerCase();
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ];
    }
    const items = await MenuItem.find(filter).sort({ isBestseller: -1, name: 1 }).lean();
    res.json({ currency: 'PKR', count: items.length, items });
  } catch (err) {
    next(err);
  }
});

export default router;
