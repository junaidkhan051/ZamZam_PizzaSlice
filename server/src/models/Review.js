import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true, trim: true, maxlength: 100 },
    menuItemId: { type: String, required: true, trim: true, maxlength: 60, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 400, default: '' },
    isApproved: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

reviewSchema.index({ userId: 1, menuItemId: 1 }, { unique: true });

export const Review = mongoose.model('Review', reviewSchema);

