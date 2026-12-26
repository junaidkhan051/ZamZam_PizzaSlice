import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { MenuItem } from '../models/MenuItem.js';
import { Promo } from '../models/Promo.js';
import { Order } from '../models/Order.js';
import { requireAuth } from '../middleware/auth.js';
import { computeItemPrice, PRICING_CONFIG } from '../utils/pricingEngine.js';

const router = express.Router();

const createOrderSchema = z.object({
  orderType: z.enum(['delivery', 'pickup']),
  customerName: z.string().min(2).max(100),
  contactNumber: z.string().regex(/^[0-9+\-\s()]{7,20}$/),
  deliveryAddress: z.string().min(3).max(300),
  nearbyLandmark: z.string().max(160).optional(),
  additionalInstructions: z.string().max(300).optional(),
  voucherCode: z.string().max(24).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(2).max(60),
        quantity: z.number().int().min(1).max(25),
        customization: z.record(z.unknown()).optional(),
      })
    )
    .min(1)
    .max(40),
});

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = createOrderSchema.parse(req.body);
    const ids = parsed.items.map((i) => i.menuItemId);
    const menuDocs = await MenuItem.find({ id: { $in: ids }, isAvailable: true }).lean();
    const docMap = new Map(menuDocs.map((m) => [m.id, m]));

    const validatedItems = [];
    let subtotal = 0;

    for (const input of parsed.items) {
      const dbItem = docMap.get(input.menuItemId);
      if (!dbItem) {
        return res.status(400).json({ error: `Unavailable or unknown menu item: ${input.menuItemId}` });
      }
      const unitPrice = computeItemPrice(dbItem, input);
      const totalPrice = unitPrice * input.quantity;
      subtotal += totalPrice;
      validatedItems.push({
        menuItemId: dbItem.id,
        name: dbItem.name,
        category: dbItem.category,
        quantity: input.quantity,
        unitPrice,
        totalPrice,
        customizationSummary: typeof input.customization?.summary === 'string' ? input.customization.summary.slice(0, 240) : '',
      });
    }

    if (subtotal < PRICING_CONFIG.minOrder) {
      return res.status(400).json({ error: `Minimum order subtotal is Rs. ${PRICING_CONFIG.minOrder}.` });
    }

    let discount = 0;
    let freeDelivery = false;
    let appliedCode;

    if (parsed.voucherCode) {
      const promo = await Promo.findOne({ code: parsed.voucherCode.trim().toUpperCase(), isActive: true }).lean();
      if (!promo || subtotal < promo.minSubtotal) {
        return res.status(400).json({ error: 'Promo code is invalid or subtotal is below minimum.' });
      }
      appliedCode = promo.code;
      freeDelivery = promo.freeDelivery;
      discount = promo.discountPercent > 0 ? Math.round((subtotal * promo.discountPercent) / 100) : 0;
    }

    const deliveryFee =
      parsed.orderType === 'pickup' || freeDelivery || subtotal >= PRICING_CONFIG.freeDeliveryThreshold
        ? 0
        : PRICING_CONFIG.deliveryFee;

    const total = Math.max(0, subtotal + deliveryFee - discount);
    const orderNumber = `ZZ-${crypto.randomInt(100000, 999999)}`;

    const order = await Order.create({
      orderNumber,
      customerId: req.user.sub,
      customerName: parsed.customerName,
      contactNumber: parsed.contactNumber,
      orderType: parsed.orderType,
      deliveryAddress: parsed.orderType === 'pickup' ? 'Chowk Marley Main Branch (Self Pickup)' : parsed.deliveryAddress,
      nearbyLandmark: parsed.nearbyLandmark,
      additionalInstructions: parsed.additionalInstructions,
      paymentMethod: parsed.orderType === 'delivery' ? 'cod' : 'cash_pickup',
      items: validatedItems,
      subtotal,
      deliveryFee,
      discount,
      voucherCode: appliedCode,
      total,
      status: 'confirmed',
      progressPercent: 20,
    });

    return res.status(201).json({ order });
  } catch (err) {
    return next(err);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ customerId: req.user.sub }).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ count: orders.length, orders });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.user.sub });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.status !== 'confirmed') {
      return res.status(400).json({ error: 'Only newly confirmed orders can be cancelled.' });
    }
    order.status = 'cancelled';
    order.progressPercent = 0;
    await order.save();
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

export default router;
