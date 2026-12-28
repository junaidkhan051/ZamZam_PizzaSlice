import mongoose from 'mongoose';

export const EXPENSE_CATEGORIES = [
  'ingredients',
  'utilities',
  'salaries',
  'rent',
  'packaging',
  'maintenance',
  'marketing',
  'other',
];

const expenseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    category: { type: String, required: true, enum: EXPENSE_CATEGORIES, index: true },
    amount: { type: Number, required: true, min: 1, max: 10000000 },
    date: { type: Date, default: Date.now, index: true },
    paymentMethod: { type: String, enum: ['cash', 'bank', 'card', 'other'], default: 'cash' },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

expenseSchema.index({ date: -1, category: 1 });

export const Expense = mongoose.model('Expense', expenseSchema);

