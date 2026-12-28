import mongoose from 'mongoose';

export const MENU_CATEGORIES = ['pizza','slices','zinger-burgers','beef-burgers','chicken-burgers','shawarma','wraps-rolls','sandwiches','fries-sides','pasta','fried-chicken','family-deals','combo-deals','beverages','desserts'];

const sizeOptionSchema = new mongoose.Schema(
  {
    id: { type: String, enum: ['small','medium','large','xlarge'], required: true },
    label: { type: String, required: true, maxlength: 60 },
    urduLabel: { type: String, maxlength: 80 },
    description: { type: String, maxlength: 120 },
    price: { type: Number, required: true, min: 1, max: 100000 },
  },
  { _id: false }
);

const menuItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true, match: /^[a-zA-Z0-9_-]+$/, minlength: 2, maxlength: 60 },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    urduName: { type: String, trim: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 400 },
    urduDescription: { type: String, maxlength: 400 },
    price: { type: Number, required: true, min: 1, max: 100000 },
    category: { type: String, required: true, enum: MENU_CATEGORIES, index: true },
    image: { type: String, required: true, maxlength: 500 },
    fallbackCategory: { type: String, enum: ['pizza','slices','burger','shawarma','fries','pasta','chicken','drink','dessert'], default: 'pizza' },
    isSpicy: { type: Boolean, default: false },
    isVegetarian: { type: Boolean, default: false },
    isBestseller: { type: Boolean, default: false },
    isFeaturedDeal: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true, index: true },
    stockQuantity: { type: Number, default: 50, min: 0, max: 100000 },
    lowStockThreshold: { type: Number, default: 10, min: 0, max: 1000 },
    dealItems: [{ type: String, maxlength: 100 }],
    customizable: { type: Boolean, default: false },
    customizationType: { type: String, enum: ['pizza','burger','shawarma','standard'], default: 'standard' },
    availableSizes: [sizeOptionSchema],
  },
  { timestamps: true }
);

menuItemSchema.index({ category: 1, isAvailable: 1, isBestseller: -1, name: 1 });
export const MenuItem = mongoose.model('MenuItem', menuItemSchema);
