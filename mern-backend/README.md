# Zam Zam Pizza Slice — Companion MERN Backend

Standalone **MongoDB + Mongoose + Express + Node.js** backend mirroring the live Firebase + Express API used in the web preview.

## Quick Start

1. Install dependencies:
   ```bash
   cd mern-backend
   npm install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Update `MONGO_URI` (local MongoDB or MongoDB Atlas), `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.

3. Seed sample categories, menu items, promo codes (`SLICE20`, `FREEDEL`), and admin account:
   ```bash
   npm run seed
   ```

4. Start the API server:
   ```bash
   npm run dev
   ```

## Core Endpoints
- `GET /api/health` — Server and MongoDB status
- `GET /api/categories` — Sorted menu categories
- `GET /api/menu?category=&search=` — Filterable menu items (PKR)
- `POST /api/auth/register` — Customer registration (`bcrypt` + JWT)
- `POST /api/auth/login` — Customer / admin login
- `GET /api/auth/me` — Current authenticated user
- `POST /api/promos/validate` — Server-side voucher check
- `POST /api/orders` — Authenticated order creation with server-recomputed PKR totals
- `GET /api/orders/mine` — Customer order history
- `PATCH /api/orders/:id/cancel` — Cancel a newly confirmed order
- `GET /api/admin/orders` — Admin order queue
- `PATCH /api/admin/orders/:id` — Admin order status progression
- `POST /api/admin/menu`, `PATCH /api/admin/menu/:id`, `DELETE /api/admin/menu/:id` — Admin menu CRUD
- `POST /api/admin/promos` — Admin promo upsert
