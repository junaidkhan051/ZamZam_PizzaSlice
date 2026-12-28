import mongoose from 'mongoose';

export const ORDER_STATUSES = ['confirmed','preparing','baking','on_the_way','delivered','cancelled'];

const orderItemSchema = new mongoose.Schema(
  {
    menuItemId: { type: String, required: true, maxlength: 60 },
    name: { type: String, required: true, maxlength: 100 },
    category: { type: String, required: true, maxlength: 40 },
    quantity: { type: Number, required: true, min: 1, max: 25 },
    unitPrice: { type: Number, required: true, min: 1 },
    totalPrice: { type: Number, required: true, min: 1 },
    customizationSummary: { type: String, default: '', maxlength: 500 },
    customization: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, maxlength: 200, default: '' },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, match: /^ZZ-[0-9]{6}$/ },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    customerName: { type: String, required: true, maxlength: 100 },
    contactNumber: { type: String, required: true, maxlength: 24 },
    orderType: { type: String, enum: ['delivery','pickup'], required: true },
    deliveryAddress: { type: String, required: true, maxlength: 300 },
    nearbyLandmark: { type: String, maxlength: 160, default: '' },
    additionalInstructions: { type: String, maxlength: 300, default: '' },
    liveCoordinates: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
      isGpsLive: { type: Boolean, default: false },
    },
    paymentMethod: { type: String, enum: ['cod','cash_pickup'], required: true },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: { validator: (items) => items.length >= 1 && items.length <= 40, message: 'Order must contain between 1 and 40 items.' },
    },
    subtotal: { type: Number, required: true, min: 1, max: 500000 },
    deliveryFee: { type: Number, required: true, min: 0, max: 10000 },
    discount: { type: Number, required: true, min: 0 },
    voucherCode: { type: String, uppercase: true, trim: true, maxlength: 24, default: null },
    total: { type: Number, required: true, min: 0, max: 500000 },
    status: { type: String, enum: ORDER_STATUSES, default: 'confirmed', index: true },
    progressPercent: { type: Number, default: 20, min: 0, max: 100 },
    estimatedDeliveryMinutes: { type: Number, default: 25, min: 0, max: 240 },
    idempotencyKey: { type: String, trim: true, maxlength: 100, default: null },
    assignedRiderId: { type: mongoose.Schema.Types.ObjectId, ref: 'StaffMember', default: null },
    assignedRiderName: { type: String, trim: true, maxlength: 100, default: '' },
    assignedRiderPhone: { type: String, trim: true, maxlength: 24, default: '' },
    loyaltyPointsUsed: { type: Number, default: 0, min: 0 },
    loyaltyDiscount: { type: Number, default: 0, min: 0 },
    statusHistory: [statusHistorySchema],
  },
  { timestamps: true }
);

orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ customerId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

export const Order = mongoose.model('Order', orderSchema);
