import mongoose from 'mongoose';

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, match: /^[A-Z0-9_-]+$/, minlength: 3, maxlength: 24 },
    discountPercent: { type: Number, default: 0, min: 0, max: 90 },
    freeDelivery: { type: Boolean, default: false },
    minSubtotal: { type: Number, default: 0, min: 0, max: 500000 },
    maxDiscount: { type: Number, default: null, min: 0, max: 500000 },
    description: { type: String, required: true, maxlength: 160 },
    isActive: { type: Boolean, default: true, index: true },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    usageLimit: { type: Number, default: null, min: 1 },
    perUserLimit: { type: Number, default: null, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const Promo = mongoose.model('Promo', promoSchema);
