import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { clearAuthCookie, requireAuth, setAuthCookie, signAuthToken } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: 'auth' });

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(100),
  phone: z.string().trim().max(24).optional().default(''),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(100),
}).strict();

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  displayName: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(24).optional(),
  defaultAddress: z.string().trim().max(260).optional(),
  nearbyLandmark: z.string().trim().max(160).optional(),
}).strict();

const dummyHash = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7ZBJ1QpQpQpQpQpQpQpQpQpQpQpQpQpQp';

function sendAuth(res, user, status = 200) {
  const token = signAuthToken(user);
  setAuthCookie(res, token);
  return res.status(status).json({ user: user.toPublicJSON() });
}

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.toLowerCase();
    const existing = await User.findOne({ email }).select('_id');
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' });

    const user = await User.create({
      name: parsed.name,
      email,
      passwordHash: await bcrypt.hash(parsed.password, 12),
      role: 'customer',
      phone: parsed.phone || '',
    });
    return sendAuth(res, user, 201);
  } catch (err) {
    return next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const user = await User.findOne({ email: parsed.email.toLowerCase() }).select('+passwordHash');
    const valid = await bcrypt.compare(parsed.password, user?.passwordHash || dummyHash);
    if (!user || !valid || !user.isActive) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    return sendAuth(res, user);
  } catch (err) {
    return next(err);
  }
});

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  return res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user.toPublicJSON() });
});

router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const parsed = profileSchema.parse(req.body);
    if (parsed.name !== undefined) req.user.name = parsed.name;
    if (parsed.displayName !== undefined) req.user.name = parsed.displayName;
    if (parsed.phone !== undefined) req.user.phone = parsed.phone;
    if (parsed.defaultAddress !== undefined) req.user.defaultAddress = parsed.defaultAddress;
    if (parsed.nearbyLandmark !== undefined) req.user.nearbyLandmark = parsed.nearbyLandmark;
    await req.user.save();
    return res.json({ user: req.user.toPublicJSON() });
  } catch (err) {
    return next(err);
  }
});

export default router;
