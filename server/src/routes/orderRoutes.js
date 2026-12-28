import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { MenuItem } from '../models/MenuItem.js';
import { Order } from '../models/Order.js';
import { Promo } from '../models/Promo.js';
import { User } from '../models/User.js';
import { LoyaltyTransaction } from '../models/LoyaltyTransaction.js';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { calculatePromoDiscount, computeItemPrice, PRICING_CONFIG } from '../utils/pricingEngine.js';
import { distanceKm, isOrderingOpen } from '../utils/restaurant.js';
import { promoAvailabilityError } from './promoRoutes.js';

const router = express.Router();
const orderLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, keyPrefix: 'orders' });

const customizationSchema = z.object({
  type: z.enum(['pizza', 'burger', 'shawarma']).optional(),
  sizeId: z.enum(['small', 'medium', 'large', 'xlarge']).optional(),
  crust: z.enum(['classic', 'thin', 'cheese_stuffed']).optional(),
  cheeseLevel: z.enum(['regular', 'extra', 'double']).optional(),
  selectedToppingIds: z.array(z.string().max(40)).max(10).optional(),
  patty: z.enum(['single', 'double']).optional(),
  extraCheese: z.boolean().optional(),
  extraSauce: z.boolean().optional(),
  removeOnions: z.boolean().optional(),
  removeTomatoes: z.boolean().optional(),
  sauce: z.enum(['garlic_mayo', 'tahini', 'spicy_chili', 'bbq']).optional(),
  spiceLevel: z.enum(['mild', 'medium', 'hot']).optional(),
  specialInstructions: z.string().max(200).optional(),
}).strict();

const createOrderSchema = z.object({
  orderType: z.enum(['delivery', 'pickup']),
  customerName: z.string().trim().min(2).max(100),
  contactNumber: z.string().trim().regex(/^(?:\+92|0)3[0-9]{9}$/, 'Enter a valid Pakistani mobile number.'),
  deliveryAddress: z.string().trim().min(3).max(300),
  nearbyLandmark: z.string().trim().max(160).optional().default(''),
  additionalInstructions: z.string().trim().max(300).optional().default(''),
  voucherCode: z.string().trim().max(24).optional(),
  liveCoordinates: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    isGpsLive: z.boolean().optional().default(false),
  }).strict().optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
  redeemPoints: z.number().int().min(0).max(50000).optional().default(0),
  items: z.array(z.object({
    menuItemId: z.string().trim().min(2).max(60),
    quantity: z.number().int().min(1).max(25),
    customization: customizationSchema.optional(),
  }).strict()).min(1).max(40),
}).strict();

function serializeOrder(order) {
  const obj = order.toObject ? order.toObject() : order;
  return { ...obj, id: obj._id.toString(), customerUid: obj.customerId.toString() };
}

async function reservePromo(promo) {
  if (!promo) return null;
  const filter = { _id: promo._id, isActive: true };
  if (promo.usageLimit) filter.usedCount = { $lt: promo.usageLimit };
  const reserved = await Promo.findOneAndUpdate(filter, { $inc: { usedCount: 1 } }, { new: true });
  return reserved;
}

async function releasePromo(promoId) {
  if (promoId) await Promo.updateOne({ _id: promoId, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
}

router.post('/', requireAuth, orderLimiter, async (req, res, next) => {
  let reservedPromoId = null;
  try {
    const parsed = createOrderSchema.parse(req.body);
    const idempotencyKey = req.headers['idempotency-key'] || parsed.idempotencyKey || null;

    if (idempotencyKey) {
      const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey });
      if (existing) return res.json({ order: serializeOrder(existing), duplicate: true });
    }

    if (!isOrderingOpen()) {
      return res.status(400).json({ error: `Ordering is currently closed. Opening hours: ${env.restaurant.openingHours}` });
    }

    if (parsed.orderType === 'delivery') {
      const normalizedAddress = parsed.deliveryAddress.trim().toLowerCase();
      if (normalizedAddress.length < 10 || ['chowk marley', 'chowk marley, punjab, pakistan'].includes(normalizedAddress)) {
        return res.status(400).json({ error: 'Please enter a complete delivery address with house/street details.' });
      }
      if (parsed.liveCoordinates) {
        const distance = distanceKm(
          env.restaurant.latitude,
          env.restaurant.longitude,
          parsed.liveCoordinates.lat,
          parsed.liveCoordinates.lng
        );
        if (distance > env.restaurant.deliveryRadiusKm) {
          return res.status(400).json({ error: `Delivery is available within ${env.restaurant.deliveryRadiusKm} km of the restaurant.` });
        }
      }
    }

    const ids = [...new Set(parsed.items.map((item) => item.menuItemId))];
    const menuDocs = await MenuItem.find({ id: { $in: ids }, isAvailable: true }).lean();
    const docMap = new Map(menuDocs.map((item) => [item.id, item]));

    const validatedItems = [];
    let subtotal = 0;
    for (const input of parsed.items) {
      const dbItem = docMap.get(input.menuItemId);
      if (!dbItem) return res.status(400).json({ error: `Unavailable or unknown menu item: ${input.menuItemId}` });
      const priced = computeItemPrice(dbItem, input);
      const totalPrice = priced.unitPrice * input.quantity;
      subtotal += totalPrice;
      validatedItems.push({
        menuItemId: dbItem.id,
        name: dbItem.name,
        category: dbItem.category,
        quantity: input.quantity,
        unitPrice: priced.unitPrice,
        totalPrice,
        customizationSummary: priced.customizationSummary,
        customization: priced.customization,
      });
    }

    if (subtotal < PRICING_CONFIG.minOrder) {
      return res.status(400).json({ error: `Minimum order subtotal is Rs. ${PRICING_CONFIG.minOrder.toLocaleString('en-PK')}.` });
    }

    let promo = null;
    let discount = 0;
    let freeDelivery = false;
    if (parsed.voucherCode) {
      promo = await Promo.findOne({ code: parsed.voucherCode.trim().toUpperCase() });
      const promoError = promoAvailabilityError(promo, subtotal);
      if (promoError) return res.status(400).json({ error: promoError });
      if (promo.perUserLimit) {
        const previousUses = await Order.countDocuments({ customerId: req.user._id, voucherCode: promo.code, status: { $ne: 'cancelled' } });
        if (previousUses >= promo.perUserLimit) {
          return res.status(400).json({ error: 'You have reached the usage limit for this promo code.' });
        }
      }
      const reserved = await reservePromo(promo);
      if (!reserved) return res.status(400).json({ error: 'This promo code has reached its usage limit.' });
      reservedPromoId = reserved._id;
      discount = calculatePromoDiscount(reserved, subtotal);
      freeDelivery = reserved.freeDelivery;
    }

    const deliveryFee = parsed.orderType === 'pickup' || freeDelivery || subtotal >= PRICING_CONFIG.freeDeliveryThreshold
      ? 0
      : PRICING_CONFIG.deliveryFee;

    let loyaltyPointsUsed = 0;
    let loyaltyDiscount = 0;
    if (parsed.redeemPoints > 0) {
      const availablePts = req.user.loyaltyPoints || 0;
      if (parsed.redeemPoints > availablePts) {
        return res.status(400).json({ error: `You only have ${availablePts} loyalty points available.` });
      }
      const maxRedeemable = Math.max(0, subtotal + deliveryFee - discount);
      loyaltyPointsUsed = Math.min(parsed.redeemPoints, maxRedeemable);
      loyaltyDiscount = loyaltyPointsUsed;
    }

    const total = Math.max(0, subtotal + deliveryFee - discount - loyaltyDiscount);

    let order = null;
    let lastError = null;
    for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
      try {
        order = await Order.create({
          orderNumber: `ZZ-${crypto.randomInt(100000, 1000000)}`,
          customerId: req.user._id,
          customerEmail: req.user.email,
          customerName: parsed.customerName,
          contactNumber: parsed.contactNumber,
          orderType: parsed.orderType,
          deliveryAddress: parsed.orderType === 'pickup' ? `${env.restaurant.address} (Self Pickup)` : parsed.deliveryAddress,
          nearbyLandmark: parsed.nearbyLandmark || '',
          additionalInstructions: parsed.additionalInstructions || '',
          liveCoordinates: parsed.orderType === 'delivery' ? parsed.liveCoordinates : undefined,
          paymentMethod: parsed.orderType === 'delivery' ? 'cod' : 'cash_pickup',
          items: validatedItems,
          subtotal,
          deliveryFee,
          discount,
          voucherCode: promo?.code || null,
          loyaltyPointsUsed,
          loyaltyDiscount,
          total,
          status: 'confirmed',
          progressPercent: 20,
          estimatedDeliveryMinutes: parsed.orderType === 'delivery' ? 25 : 15,
          idempotencyKey,
          statusHistory: [{ status: 'confirmed', changedBy: req.user._id, note: 'Order created' }],
        });
      } catch (err) {
        lastError = err;
        if (err?.code === 11000 && idempotencyKey) {
          const existing = await Order.findOne({ customerId: req.user._id, idempotencyKey });
          if (existing) {
            await releasePromo(reservedPromoId);
            return res.json({ order: serializeOrder(existing), duplicate: true });
          }
        }
        if (err?.code !== 11000) throw err;
      }
    }
    if (!order) throw lastError || new Error('Could not create order.');

    if (loyaltyPointsUsed > 0) {
      await User.updateOne({ _id: req.user._id, loyaltyPoints: { $gte: loyaltyPointsUsed } }, { $inc: { loyaltyPoints: -loyaltyPointsUsed } });
      await LoyaltyTransaction.create({
        userId: req.user._id,
        type: 'redeem',
        points: loyaltyPointsUsed,
        orderId: order._id,
        orderNumber: order.orderNumber,
        description: `Redeemed ${loyaltyPointsUsed} pts on ${order.orderNumber}`,
      }).catch(() => undefined);
    }

    await Notification.create({
      recipientRole: 'staff',
      title: `New ${order.orderType === 'delivery' ? 'Delivery' : 'Pickup'} Order ${order.orderNumber}`,
      message: `${order.customerName} ordered ${order.items.length} item(s) — Rs. ${order.total}`,
      type: 'order',
    }).catch(() => undefined);

    await MenuItem.bulkWrite(
      validatedItems.map((item) => ({
        updateOne: {
          filter: { id: item.menuItemId },
          update: [
            {
              $set: {
                stockQuantity: {
                  $max: [0, { $subtract: [{ $ifNull: ['$stockQuantity', 50] }, item.quantity] }],
                },
              },
            },
          ],
        },
      }))
    ).catch(() => undefined);

    return res.status(201).json({ order: serializeOrder(order) });
  } catch (err) {
    await releasePromo(reservedPromoId).catch(() => undefined);
    return next(err);
  }
});

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const [orders, total] = await Promise.all([
      Order.find({ customerId: req.user._id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Order.countDocuments({ customerId: req.user._id }),
    ]);
    res.json({ count: orders.length, total, page, limit, orders: orders.map(serializeOrder) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Order not found.' });
    const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, customerId: req.user._id };
    const order = await Order.findOne(filter);
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    return res.json({ order: serializeOrder(order) });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Order not found.' });
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, customerId: req.user._id, status: 'confirmed' },
      {
        $set: { status: 'cancelled', progressPercent: 0, estimatedDeliveryMinutes: 0 },
        $push: { statusHistory: { status: 'cancelled', changedBy: req.user._id, changedAt: new Date(), note: 'Cancelled by customer' } },
      },
      { new: true }
    );
    if (!order) return res.status(400).json({ error: 'Only newly confirmed orders can be cancelled.' });
    if (order.voucherCode) {
      await Promo.updateOne({ code: order.voucherCode, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    }
    return res.json({ order: serializeOrder(order) });
  } catch (err) {
    return next(err);
  }
});

export { serializeOrder };
export default router;
