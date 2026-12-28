import express from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Expense } from '../models/Expense.js';
import { PurchaseOrder } from '../models/PurchaseOrder.js';
import { SUPPLIER_CATEGORIES, Supplier } from '../models/Supplier.js';
import { requireAuth, requireStaff } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth, requireStaff);

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(140),
  contactPerson: z.string().trim().max(100).optional().default(''),
  phone: z.string().trim().max(24).optional().default(''),
  category: z.enum(SUPPLIER_CATEGORIES).optional().default('ingredients'),
  address: z.string().trim().max(240).optional().default(''),
}).strict();

const purchaseSchema = z.object({
  supplierId: z.string().min(1),
  itemDescription: z.string().trim().min(2).max(200),
  quantityLabel: z.string().trim().max(60).optional().default('1 lot'),
  totalCost: z.number().min(1).max(10000000),
}).strict();

router.get('/', async (_req, res, next) => {
  try {
    const [suppliers, purchases] = await Promise.all([
      Supplier.find().sort({ name: 1 }).limit(100).lean(),
      PurchaseOrder.find().sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    res.json({ suppliers, purchases });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = supplierSchema.parse(req.body);
    const supplier = await Supplier.create(parsed);
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Supplier not found.' });
    const deleted = await Supplier.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Supplier not found.' });
    return res.json({ deleted: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/purchases', async (req, res, next) => {
  try {
    const parsed = purchaseSchema.parse(req.body);
    if (!mongoose.isValidObjectId(parsed.supplierId)) return res.status(404).json({ error: 'Supplier not found.' });
    const supplier = await Supplier.findById(parsed.supplierId).lean();
    if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });

    const purchase = await PurchaseOrder.create({
      supplierId: supplier._id,
      supplierName: supplier.name,
      itemDescription: parsed.itemDescription,
      quantityLabel: parsed.quantityLabel,
      totalCost: parsed.totalCost,
      status: 'ordered',
      recordedBy: req.user._id,
    });
    return res.status(201).json({ purchase });
  } catch (err) {
    return next(err);
  }
});

router.patch('/purchases/:id/receive', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Purchase order not found.' });
    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) return res.status(404).json({ error: 'Purchase order not found.' });
    if (po.status === 'received') return res.json({ purchase: po });

    po.status = 'received';
    po.receivedAt = new Date();
    await po.save();

    const supplier = await Supplier.findById(po.supplierId).select('category').lean();
    const expenseCat = ['ingredients', 'packaging', 'utilities'].includes(supplier?.category || '')
      ? supplier.category
      : 'other';

    await Expense.create({
      title: `PO: ${po.itemDescription} (${po.supplierName})`,
      category: expenseCat,
      amount: po.totalCost,
      paymentMethod: 'cash',
      notes: `Auto-logged from Purchase Order (${po.quantityLabel})`,
      recordedBy: req.user._id,
    });

    return res.json({ purchase: po });
  } catch (err) {
    return next(err);
  }
});

export default router;

