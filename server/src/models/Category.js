import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true, lowercase: true, match: /^[a-z0-9-]+$/, minlength: 2, maxlength: 40 },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    urduName: { type: String, required: true, trim: true, maxlength: 80 },
    icon: { type: String, required: true, maxlength: 8 },
    description: { type: String, required: true, maxlength: 240 },
    sortOrder: { type: Number, default: 0, min: 0, max: 100, index: true },
  },
  { timestamps: true }
);

export const Category = mongoose.model('Category', categorySchema);
