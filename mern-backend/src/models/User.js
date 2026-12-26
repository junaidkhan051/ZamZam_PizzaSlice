import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    phone: { type: String, trim: true, maxlength: 24 },
    defaultAddress: { type: String, trim: true, maxlength: 260 },
    nearbyLandmark: { type: String, trim: true, maxlength: 160 },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
