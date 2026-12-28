import mongoose from 'mongoose';

const budgetSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'restaurant_budget' },
    dailyBudget: { type: Number, required: true, min: 0, max: 10000000, default: 15000 },
    weeklyBudget: { type: Number, required: true, min: 0, max: 50000000, default: 90000 },
    monthlyBudget: { type: Number, required: true, min: 0, max: 200000000, default: 350000 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

export const BudgetSettings = mongoose.model('BudgetSettings', budgetSettingsSchema);

