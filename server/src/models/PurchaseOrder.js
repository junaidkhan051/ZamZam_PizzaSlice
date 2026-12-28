import mongoose from 'mongoose';

const purchaseOrderSchema = new mongoose.Schema(
  {
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    supplierName: { type: String, required: true, trim: true, maxlength: 140 },
    itemDescription: { type: String, required: true, trim: true, maxlength: 200 },
    quantityLabel: { type: String, trim: true, maxlength: 60, default: '1 lot' },
    totalCost: { type: Number, required: true, min: 1, max: 10000000 },
    status: { type: String, enum: ['ordered', 'received', 'cancelled'], default: 'ordered', index: true },
    receivedAt: { type: Date, default: null },
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

purchaseOrderSchema.index({ createdAt: -1 });

export const PurchaseOrder = mongoose.model('PurchaseOrder', purchaseOrderSchema);

