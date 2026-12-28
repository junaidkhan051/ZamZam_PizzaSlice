import express from 'express';
import { LoyaltyTransaction } from '../models/LoyaltyTransaction.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const [user, transactions] = await Promise.all([
      User.findById(req.user._id).select('loyaltyPoints').lean(),
      LoyaltyTransaction.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);
    res.json({
      points: user?.loyaltyPoints || 0,
      pointValuePkr: 1,
      earnRule: '1 point per Rs. 100 on delivered orders',
      transactions,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

