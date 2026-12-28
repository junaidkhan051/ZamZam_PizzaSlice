import mongoose from 'mongoose';

export const SUPPLIER_CATEGORIES = ['ingredients', 'packaging', 'utilities', 'equipment', 'other'];

const supplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    contactPerson: { type: String, trim: true, maxlength: 100, default: '' },
    phone: { type: String, trim: true, maxlength: 24, default: '' },
    category: { type: String, enum: SUPPLIER_CATEGORIES, default: 'ingredients' },
    address: { type: String, trim: true, maxlength: 240, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Supplier = mongoose.model('Supplier', supplierSchema);

