import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { assertServerEnv, env } from './config/env.js';

async function start() {
  assertServerEnv();
  await connectDB();
  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Zam Zam Pizza Slice MERN API listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start MERN server:', err.message);
  process.exit(1);
});
