import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { connectDB } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import menuRoutes from './routes/menuRoutes.js';
import promoRoutes from './routes/promoRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();
const port = Number(process.env.PORT) || 5000;

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
app.use(express.json({ limit: '256kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    stack: 'MERN (MongoDB, Express, React, Node.js)',
    mongoState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    currency: 'PKR',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api', menuRoutes);
app.use('/api/promos', promoRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, _req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Invalid request payload', details: err.errors });
  }
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in environment variables.');
  }
  await connectDB();
  app.listen(port, () => {
    console.log(`Zam Zam Pizza Slice MERN API listening on http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start MERN server:', err);
  process.exit(1);
});
