import mongoose from 'mongoose';

export const STAFF_ROLES = ['manager', 'chef', 'rider', 'cashier', 'helper', 'cleaner'];
export const STAFF_SHIFTS = ['morning', 'evening', 'night', 'full_day'];
export const STAFF_STATUSES = ['active', 'on_leave', 'inactive'];

const staffMemberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    role: { type: String, required: true, enum: STAFF_ROLES, index: true },
    phone: { type: String, trim: true, maxlength: 24, default: '' },
    shift: { type: String, enum: STAFF_SHIFTS, default: 'full_day' },
    monthlySalary: { type: Number, required: true, min: 0, max: 1000000 },
    status: { type: String, enum: STAFF_STATUSES, default: 'active', index: true },
    joinedAt: { type: Date, default: Date.now },
    notes: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { timestamps: true }
);

export const StaffMember = mongoose.model('StaffMember', staffMemberSchema);

