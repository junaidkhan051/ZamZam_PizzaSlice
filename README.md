# Zam Zam Pizza Slice — Proper MERN App

A full-stack restaurant ordering application built with:

- **MongoDB + Mongoose** — categories, menu items, users, promos, and orders
- **Express + Node.js** — REST API, JWT authentication, server-side pricing, admin APIs
- **React + TypeScript + Vite + Tailwind CSS** — customer storefront and admin dashboard

Firebase has been removed. MongoDB is now the single source of truth for menu prices, availability, promos, users, and orders.

## Features

- 15 categories and 68 seeded menu items
- English/Urdu UI
- Search, category filtering, and sorting
- Pizza, burger, and shawarma customization
- Persistent browser cart with validation
- Email/password registration and login
- JWT stored in an httpOnly cookie; Bearer tokens also work for API clients
- Delivery and pickup cash orders
- Server-side price, promo, minimum-order, opening-hours, and delivery-radius validation
- Idempotent order creation to prevent duplicate orders on retry
- Customer order history, cancellation, profile defaults, and live status polling
- Admin dashboard for orders, menu items, availability, and promos
- Accurate admin order/revenue summary from MongoDB aggregation
- Optional WhatsApp order-copy link configured by environment variable

## Project structure

```text
.
├── public/images/          # Local food images served by Vite/Express
├── shared/pricing.json     # Shared customization and delivery pricing constants
├── server/src/
│   ├── config/             # Environment and MongoDB connection
│   ├── middleware/         # JWT auth and rate limiting
│   ├── models/             # Mongoose models
│   ├── routes/             # Auth, menu, promo, order, and admin APIs
│   ├── seed/catalog.json   # Full 15-category / 68-item seed catalog
│   ├── utils/              # Pricing and restaurant helpers
│   ├── app.js              # Express app factory
│   ├── seed.js             # Database seed script
│   └── server.js           # API entry point
└── src/
    ├── components/         # React UI components
    ├── contexts/           # Auth context
    ├── data/               # UI defaults and shared pricing import
    ├── services/api.ts     # Typed MERN API client
    └── types/              # Shared frontend types
```

## Prerequisites

- Node.js 20 or newer
- MongoDB running locally, or a MongoDB Atlas connection string

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your environment file.

   Windows PowerShell:

   ```powershell
   Copy-Item .env.example .env
   ```

   macOS/Linux:

   ```bash
   cp .env.example .env
   ```

3. Edit `.env`:

   - Set `MONGO_URI` to your local MongoDB or Atlas URI.
   - Set `JWT_SECRET` to a long random value of at least 32 characters.
   - Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for the first admin account.
   - Set `RESTAURANT_PHONE` and `RESTAURANT_WHATSAPP_PHONE` to the real restaurant numbers.
   - Review opening hours, coordinates, and delivery radius.

4. Seed MongoDB:

   ```bash
   npm run seed
   ```

   This inserts 15 categories, 68 menu items, `SLICE20`, `FREEDEL`, and the admin user if it does not already exist. Re-running seed preserves existing catalog/admin changes.

   To intentionally overwrite catalog records with the seed catalog:

   ```bash
   npm run seed:force
   ```

5. Start frontend and backend together:

   ```bash
   npm run dev
   ```

   - Frontend: `http://localhost:5173`
   - API: `http://localhost:5000/api/health`

   Vite proxies `/api` requests to Express during development.

## Production build

```bash
npm run build
npm start
```

In production, Express serves the built React app from `dist/` and the API from `/api` on the same origin.

Before production deployment:

- Use MongoDB Atlas or a secured MongoDB server.
- Set a strong `JWT_SECRET`.
- Set `NODE_ENV=production` through `npm start`.
- Serve behind HTTPS so the auth cookie is secure.
- Set `CORS_ORIGIN` to the real frontend origin if frontend and API are separate.
- Set `TRUST_PROXY=true` only when running behind a trusted reverse proxy.
- Replace seeded prices, promos, phone, WhatsApp number, hours, and delivery radius with real restaurant values.
- Back up MongoDB and monitor API/database health.

## Main API endpoints

### Public

- `GET /api/health`
- `GET /api/config`
- `GET /api/categories`
- `GET /api/menu?category=pizza&search=tikka`
- `POST /api/promos/validate`

### Auth

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`
- `PATCH /api/auth/me`

### Customer orders

- `POST /api/orders` — creates an order with server-recomputed MongoDB prices
- `GET /api/orders/mine`
- `GET /api/orders/:id`
- `PATCH /api/orders/:id/cancel`

Send an `Idempotency-Key` header when creating an order. Repeating the same request with the same key returns the existing order instead of creating a duplicate.

### Admin

- `GET /api/admin/summary`
- `GET /api/admin/orders`
- `PATCH /api/admin/orders/:id`
- `GET /api/admin/menu`
- `POST /api/admin/menu`
- `PATCH /api/admin/menu/:id`
- `DELETE /api/admin/menu/:id`
- `GET /api/admin/categories`
- `POST /api/admin/categories`
- `GET /api/admin/promos`
- `POST /api/admin/promos`
- `DELETE /api/admin/promos/:code`

## Tests and checks

```bash
npm run typecheck
npm test
npm run build
```

The integration test starts an in-memory MongoDB instance, seeds a small catalog, registers/logs in users, checks admin protection, creates an order with server-side pricing, verifies idempotency, and checks promo/order flows.

## Important notes

- Menu and promo changes made in the admin dashboard immediately affect checkout because Express reads them from MongoDB.
- Customization add-on prices live in `shared/pricing.json` and are used by both React and Express.
- Order status in the tracker refreshes from MongoDB every 5 seconds. The route graphic is a progress visualization, not rider GPS.
- Online payment, rider assignment, SMS/email notifications, inventory quantities, and password reset are not included yet.
