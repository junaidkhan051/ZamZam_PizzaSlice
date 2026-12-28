import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from './config/env.js';
import authRoutes from './routes/authRoutes.js';
import menuRoutes from './routes/menuRoutes.js';
import promoRoutes from './routes/promoRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import managerRoutes from './routes/managerRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import dispatchRoutes from './routes/dispatchRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import loyaltyRoutes from './routes/loyaltyRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { PRICING_CONFIG } from './utils/pricingEngine.js';
import { HttpError } from './utils/httpError.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(currentDir, '../..');
const distDir = path.join(projectRoot, 'dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('CORS origin is not allowed.'));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '256kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
    if (env.isProduction) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      stack: 'MERN (MongoDB, Express, React, Node.js)',
      mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      currency: PRICING_CONFIG.currency,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', menuRoutes);
  app.use('/api/promos', promoRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/manager', managerRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/dispatch', dispatchRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/loyalty', loyaltyRoutes);
  app.use('/api/suppliers', supplierRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));

  if (env.isProduction && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: err.issues[0]?.message || 'Invalid request payload.',
        details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.code === 11000) return res.status(409).json({ error: 'A record with the same unique value already exists.' });
    if (err?.name === 'ValidationError') return res.status(400).json({ error: err.message });
    if (err?.name === 'CastError') return res.status(400).json({ error: 'Invalid identifier.' });
    if (err?.message === 'CORS origin is not allowed.') return res.status(403).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
