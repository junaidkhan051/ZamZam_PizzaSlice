import mongoose from 'mongoose';

const loyaltyTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['earn', 'redeem'], required: true },
    points: { type: Number, required: true, min: 1 },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
    orderNumber: { type: String, default: '' },
    description: { type: String, trim: true, maxlength: 200, required: true },
  },
  { timestamps: true }
);

loyaltyTransactionSchema.index({ userId: 1, createdAt: -1 });

export const LoyaltyTransaction = mongoose.model('LoyaltyTransaction', loyaltyTransactionSchema);

