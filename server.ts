import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import {
  CATALOG_ITEMS,
  CATALOG_PROMOS,
  RESTAURANT_PRICING_CONFIG,
  computeAuthoritativeLineItem,
  validatePromoCode,
  type ValidatedItemInput,
} from './src/server/catalogPricing.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

const firebaseConfig = loadFirebaseConfig();
const adminApp = getApps().length ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || RESTAURANT_PRICING_CONFIG.adminEmailDefault).trim().toLowerCase();

interface AuthedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google before checkout.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing bearer token.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please use a verified Google account email to place orders.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const email = req.user?.email?.toLowerCase();
  if (!email || !req.user?.email_verified || email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '256kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'zam-zam-pizza-slice-api',
      currency: RESTAURANT_PRICING_CONFIG.currency,
      catalogCount: Object.keys(CATALOG_ITEMS).length,
      companionStack: 'MERN (MongoDB, Express, React, Node.js)',
      timestamp: new Date().toISOString(),
    });
  });

  // Public Menu Catalog Query
  app.get('/api/menu', (req, res) => {
    const category = sanitizeText(req.query.category, 40).toLowerCase();
    const search = sanitizeText(req.query.search, 80).toLowerCase();
    let items = Object.values(CATALOG_ITEMS);
    if (category && category !== 'all') {
      items = items.filter((item) => item.category === category);
    }
    if (search) {
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(search) ||
          item.category.toLowerCase().includes(search)
      );
    }
    res.json({
      currency: RESTAURANT_PRICING_CONFIG.currency,
      count: items.length,
      items,
      pricingConfig: {
        minOrder: RESTAURANT_PRICING_CONFIG.minOrder,
        deliveryFee: RESTAURANT_PRICING_CONFIG.deliveryFee,
        freeDeliveryThreshold: RESTAURANT_PRICING_CONFIG.freeDeliveryThreshold,
      },
    });
  });

  // Promo Validation
  app.post('/api/promos/validate', (req, res) => {
    const code = sanitizeText(req.body?.code, 24);
    const subtotalRaw = Number(req.body?.subtotal);
    const subtotal = Number.isFinite(subtotalRaw) && subtotalRaw >= 0 ? Math.min(subtotalRaw, 500000) : 0;
    const result = validatePromoCode(code, subtotal);
    res.status(result.valid ? 200 : 400).json(result);
  });

  // Authoritative Order Validation (Protected by Firebase ID Token)
  app.post('/api/orders/validate', requireAuth, (req: AuthedRequest, res) => {
    const body = req.body ?? {};
    const orderType = body.orderType === 'pickup' ? 'pickup' : body.orderType === 'delivery' ? 'delivery' : null;
    if (!orderType) {
      res.status(400).json({ error: 'Order type must be delivery or pickup.' });
      return;
    }

    const customerName = sanitizeText(body.customerName, 100);
    const contactNumber = sanitizeText(body.contactNumber, 24);
    const deliveryAddress =
      orderType === 'pickup'
        ? 'Chowk Marley Main Branch (Self Pickup)'
        : sanitizeText(body.deliveryAddress, 300);

    if (customerName.length < 2) {
      res.status(400).json({ error: 'Please enter a valid full name (minimum 2 characters).' });
      return;
    }
    if (!/^[0-9+\-\s()]{7,20}$/.test(contactNumber)) {
      res.status(400).json({ error: 'Please enter a valid Pakistani contact or WhatsApp phone number.' });
      return;
    }
    if (orderType === 'delivery' && deliveryAddress.length < 5) {
      res.status(400).json({ error: 'Please enter a complete delivery address in Chowk Marley.' });
      return;
    }

    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 40) {
      res.status(400).json({ error: 'Order must contain between 1 and 40 valid items.' });
      return;
    }

    const validatedItems = [];
    let subtotal = 0;

    for (const rawItem of body.items as ValidatedItemInput[]) {
      if (!rawItem || typeof rawItem.menuItemId !== 'string') {
        res.status(400).json({ error: 'Malformed cart item detected.' });
        return;
      }
      const result = computeAuthoritativeLineItem(rawItem);
      if (result.ok === false) {
        res.status(400).json({ error: result.error });
        return;
      }
      validatedItems.push(result.item);
      subtotal += result.item.totalPrice;
    }

    if (subtotal < RESTAURANT_PRICING_CONFIG.minOrder) {
      res.status(400).json({
        error: `Minimum order subtotal is Rs. ${RESTAURANT_PRICING_CONFIG.minOrder.toLocaleString('en-PK')}.`,
      });
      return;
    }

    const rawVoucherCode = sanitizeText(body.voucherCode, 24);
    let appliedPromoCode: string | undefined;
    let discount = 0;
    let freeDeliveryByPromo = false;

    if (rawVoucherCode) {
      const promoCheck = validatePromoCode(rawVoucherCode, subtotal);
      if (promoCheck.valid && promoCheck.code) {
        appliedPromoCode = promoCheck.code;
        discount = promoCheck.discountAmount;
        freeDeliveryByPromo = promoCheck.freeDelivery;
      } else {
        res.status(400).json({ error: promoCheck.reason || 'Invalid promo code.' });
        return;
      }
    }

    const deliveryFee =
      orderType === 'pickup' || freeDeliveryByPromo || subtotal >= RESTAURANT_PRICING_CONFIG.freeDeliveryThreshold
        ? 0
        : RESTAURANT_PRICING_CONFIG.deliveryFee;

    const total = Math.max(0, subtotal + deliveryFee - discount);
    const randomSix = crypto.randomInt(100000, 999999);
    const orderNumber = `ZZ-${randomSix}`;

    res.json({
      serverValidated: true,
      orderNumber,
      customerUid: req.user?.uid,
      customerEmail: req.user?.email,
      orderType,
      paymentMethod: orderType === 'delivery' ? 'cod' : 'cash_pickup',
      deliveryAddress,
      items: validatedItems,
      subtotal,
      deliveryFee,
      discount,
      voucherCode: appliedPromoCode ?? null,
      total,
      estimatedDeliveryMinutes: orderType === 'delivery' ? 25 : 15,
      currency: RESTAURANT_PRICING_CONFIG.currency,
      validatedAt: new Date().toISOString(),
    });
  });

  // Protected Admin Summary Endpoint
  app.get('/api/admin/summary', requireAuth, requireAdmin, (_req, res) => {
    const items = Object.values(CATALOG_ITEMS);
    const byCategory: Record<string, number> = {};
    for (const item of items) {
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
    }
    res.json({
      adminVerified: true,
      catalogCount: items.length,
      activePromos: Object.values(CATALOG_PROMOS).filter((p) => p.isActive).map((p) => p.code),
      categories: byCategory,
      pricingConfig: RESTAURANT_PRICING_CONFIG,
      architecture: {
        activeDatabase: 'Firebase Firestore',
        liveApi: 'Express + Firebase Admin Token Verification',
        companionBackend: 'mern-backend (MongoDB, Mongoose, Express, Node.js)',
      },
    });
  });

  // API 404 handler
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend middleware (Vite in dev, static build in prod)
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Zam Zam Pizza Slice server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
