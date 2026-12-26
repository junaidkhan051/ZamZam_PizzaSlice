import mongoose from 'mongoose';

const sizeOptionSchema = new mongoose.Schema(
  {
    id: { type: String, enum: ['small', 'medium', 'large', 'xlarge'], required: true },
    label: { type: String, required: true },
    urduLabel: { type: String },
    description: { type: String },
    price: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const menuItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    urduName: { type: String, trim: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 400 },
    urduDescription: { type: String, maxlength: 400 },
    price: { type: Number, required: true, min: 1, max: 100000 },
    category: { type: String, required: true, index: true },
    image: { type: String, required: true, maxlength: 500 },
    isSpicy: { type: Boolean, default: false },
    isVegetarian: { type: Boolean, default: false },
    isBestseller: { type: Boolean, default: false },
    isFeaturedDeal: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    dealItems: [{ type: String, maxlength: 100 }],
    customizable: { type: Boolean, default: false },
    customizationType: { type: String, enum: ['pizza', 'burger', 'shawarma', 'standard'], default: 'standard' },
    availableSizes: [sizeOptionSchema],
  },
  { timestamps: true }
);

export const MenuItem = mongoose.model('MenuItem', menuItemSchema);
