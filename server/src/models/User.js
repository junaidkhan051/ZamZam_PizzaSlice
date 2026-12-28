import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['customer', 'manager', 'admin'], default: 'customer', index: true },
    phone: { type: String, trim: true, maxlength: 24, default: '' },
    defaultAddress: { type: String, trim: true, maxlength: 260, default: '' },
    nearbyLandmark: { type: String, trim: true, maxlength: 160, default: '' },
    isActive: { type: Boolean, default: true },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    tokenVersion: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    name: this.name,
    displayName: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone || '',
    defaultAddress: this.defaultAddress || '',
    nearbyLandmark: this.nearbyLandmark || '',
    loyaltyPoints: this.loyaltyPoints || 0,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const User = mongoose.model('User', userSchema);
