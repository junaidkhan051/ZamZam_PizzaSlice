import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    menuItemId: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1, max: 25 },
    unitPrice: { type: Number, required: true, min: 1 },
    totalPrice: { type: Number, required: true, min: 1 },
    customizationSummary: { type: String, default: '' },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerName: { type: String, required: true, maxlength: 100 },
    contactNumber: { type: String, required: true, maxlength: 24 },
    orderType: { type: String, enum: ['delivery', 'pickup'], required: true },
    deliveryAddress: { type: String, required: true, maxlength: 300 },
    nearbyLandmark: { type: String, maxlength: 160 },
    additionalInstructions: { type: String, maxlength: 300 },
    paymentMethod: { type: String, enum: ['cod', 'cash_pickup'], required: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 1 },
    deliveryFee: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0 },
    voucherCode: { type: String },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['confirmed', 'preparing', 'baking', 'on_the_way', 'delivered', 'cancelled'],
      default: 'confirmed',
      index: true,
    },
    progressPercent: { type: Number, default: 20, min: 0, max: 100 },
  },
  { timestamps: true }
);

export const Order = mongoose.model('Order', orderSchema);
