import 'dotenv/config';
import { createApp } from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';
import { assertServerEnv } from '../server/src/config/env.js';

const app = createApp();
let readyPromise = null;

async function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      assertServerEnv();
      await connectDB();
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

export default async function handler(req, res) {
  try {
    await ensureReady();
    return app(req, res);
  } catch (err) {
    console.error('Vercel API initialization error:', err);
    return res.status(500).json({ error: err?.message || 'Server configuration error.' });
  }
}
