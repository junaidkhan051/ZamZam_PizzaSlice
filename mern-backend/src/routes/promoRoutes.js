import express from 'express';
import { z } from 'zod';
import { Promo } from '../models/Promo.js';

const router = express.Router();

const promoSchema = z.object({
  code: z.string().min(1).max(24),
  subtotal: z.number().min(0).max(500000),
});

router.post('/validate', async (req, res, next) => {
  try {
    const { code, subtotal } = promoSchema.parse(req.body);
    const promo = await Promo.findOne({ code: code.trim().toUpperCase(), isActive: true }).lean();
    if (!promo) {
      return res.status(400).json({ valid: false, reason: 'Invalid or inactive promo code.' });
    }
    if (subtotal < promo.minSubtotal) {
      return res.status(400).json({
        valid: false,
        code: promo.code,
        reason: `Minimum order of Rs. ${promo.minSubtotal} required for ${promo.code}.`,
      });
    }
    const discountAmount = promo.discountPercent > 0 ? Math.round((subtotal * promo.discountPercent) / 100) : 0;
    return res.json({
      valid: true,
      code: promo.code,
      discountPercent: promo.discountPercent,
      freeDelivery: promo.freeDelivery,
      discountAmount,
      description: promo.description,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
