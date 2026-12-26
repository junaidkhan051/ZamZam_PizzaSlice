import mongoose from 'mongoose';

const promoSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 24 },
    discountPercent: { type: Number, default: 0, min: 0, max: 90 },
    freeDelivery: { type: Boolean, default: false },
    minSubtotal: { type: Number, default: 0, min: 0 },
    description: { type: String, required: true, maxlength: 160 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Promo = mongoose.model('Promo', promoSchema);
