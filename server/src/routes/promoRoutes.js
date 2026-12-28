import express from 'express';
import { z } from 'zod';
import { Promo } from '../models/Promo.js';
import { calculatePromoDiscount } from '../utils/pricingEngine.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = express.Router();
const promoLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, keyPrefix: 'promo' });
const promoSchema = z.object({
  code: z.string().trim().min(1).max(24),
  subtotal: z.number().min(0).max(500000),
}).strict();

export function promoAvailabilityError(promo, subtotal, now = new Date()) {
  if (!promo || !promo.isActive) return 'Invalid or inactive promo code.';
  if (promo.startsAt && now < promo.startsAt) return 'This promo code is not active yet.';
  if (promo.expiresAt && now > promo.expiresAt) return 'This promo code has expired.';
  if (promo.usageLimit && promo.usedCount >= promo.usageLimit) return 'This promo code has reached its usage limit.';
  if (subtotal < promo.minSubtotal) return `Minimum order of Rs. ${promo.minSubtotal.toLocaleString('en-PK')} required for ${promo.code}.`;
  return null;
}

router.post('/validate', promoLimiter, async (req, res, next) => {
  try {
    const { code, subtotal } = promoSchema.parse(req.body);
    const promo = await Promo.findOne({ code: code.trim().toUpperCase() }).lean();
    const error = promoAvailabilityError(promo, subtotal);
    if (error) return res.status(400).json({ valid: false, code: promo?.code, reason: error });
    return res.json({
      valid: true,
      code: promo.code,
      discountPercent: promo.discountPercent,
      freeDelivery: promo.freeDelivery,
      discountAmount: calculatePromoDiscount(promo, subtotal),
      description: promo.description,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
