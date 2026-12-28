import express from 'express';
import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import { PRICING, PRICING_CONFIG } from '../utils/pricingEngine.js';
import { publicRestaurantConfig } from '../utils/restaurant.js';

const router = express.Router();

router.get('/config', (_req, res) => {
  res.json({
    restaurant: publicRestaurantConfig(),
    pricing: PRICING_CONFIG,
    customization: {
      crustPrices: PRICING.crustPrices,
      cheesePrices: PRICING.cheesePrices,
      toppings: PRICING.toppings,
      burgerAddons: PRICING.burgerAddons,
      shawarmaAddons: PRICING.shawarmaAddons,
    },
  });
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 }).lean();
    res.json({ count: categories.length, categories });
  } catch (err) {
    next(err);
  }
});

router.get('/menu', async (req, res, next) => {
  try {
    const filter = { isAvailable: true };
    if (typeof req.query.category === 'string' && req.query.category !== 'all') {
      filter.category = req.query.category.trim().toLowerCase().slice(0, 40);
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { urduName: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ];
    }
    const items = await MenuItem.find(filter).sort({ isBestseller: -1, name: 1 }).limit(300).lean();
    res.json({ currency: PRICING_CONFIG.currency, count: items.length, items, pricing: PRICING_CONFIG });
  } catch (err) {
    next(err);
  }
});

export default router;
