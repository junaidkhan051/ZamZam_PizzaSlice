import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
process.env.ENFORCE_ORDERING_HOURS = 'false';
process.env.CORS_ORIGIN = 'http://localhost:5173';

let mongo;
let server;
let baseUrl;
let connectDB;
let disconnectDB;
let Category;
let MenuItem;
let Promo;
let User;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  return { response, body, cookie: response.headers.get('set-cookie') };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri('zam_zam_test');

  ({ connectDB, disconnectDB } = await import('../src/config/db.js'));
  ({ Category } = await import('../src/models/Category.js'));
  ({ MenuItem } = await import('../src/models/MenuItem.js'));
  ({ Promo } = await import('../src/models/Promo.js'));
  ({ User } = await import('../src/models/User.js'));
  const { createApp } = await import('../src/app.js');

  await connectDB(process.env.MONGO_URI);
  await Category.create({
    id: 'pizza',
    name: 'Pizzas',
    urduName: 'پیزا',
    icon: '🍕',
    description: 'Fresh pizzas',
    sortOrder: 0,
  });
  await MenuItem.create({
    id: 'pz-test',
    name: 'Test Pizza',
    urduName: 'ٹیسٹ پیزا',
    description: 'Pizza used by integration tests',
    price: 650,
    category: 'pizza',
    image: '/images/hero-pizza.jpg',
    fallbackCategory: 'pizza',
    customizable: true,
    customizationType: 'pizza',
    availableSizes: [
      { id: 'small', label: 'Small', urduLabel: 'چھوٹا', description: '1 person', price: 650 },
      { id: 'medium', label: 'Medium', urduLabel: 'درمیانہ', description: '2 people', price: 1150 },
      { id: 'large', label: 'Large', urduLabel: 'بڑا', description: '3 people', price: 1750 },
      { id: 'xlarge', label: 'Extra Large', urduLabel: 'بہت بڑا', description: '4 people', price: 2450 },
    ],
  });
  await Promo.create({
    code: 'SLICE20',
    discountPercent: 20,
    freeDelivery: false,
    minSubtotal: 500,
    maxDiscount: 1000,
    description: '20% off',
    isActive: true,
  });

  const bcrypt = (await import('bcryptjs')).default;
  await User.create({
    name: 'Test Admin',
    email: 'admin@test.local',
    passwordHash: await bcrypt.hash('admin-password', 12),
    role: 'admin',
  });

  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disconnectDB) await disconnectDB();
  if (mongo) await mongo.stop();
});

test('health, config, categories, and menu are served from MERN API', async () => {
  const health = await request('/api/health');
  assert.equal(health.response.status, 200);
  assert.equal(health.body.mongoState, 'connected');

  const config = await request('/api/config');
  assert.equal(config.response.status, 200);
  assert.equal(config.body.pricing.minOrder, 400);

  const categories = await request('/api/categories');
  assert.equal(categories.body.count, 1);

  const menu = await request('/api/menu?category=pizza');
  assert.equal(menu.body.count, 1);
  assert.equal(menu.body.items[0].id, 'pz-test');
});

test('customer can register, order with server pricing, and retry idempotently', async () => {
  const register = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Customer',
      email: 'customer@test.local',
      password: 'customer-password',
      phone: '03001234567',
    }),
  });
  assert.equal(register.response.status, 201);
  assert.ok(register.cookie?.includes('zam_zam_auth='));
  const cookie = register.cookie.split(';')[0];

  const adminAttempt = await request('/api/admin/summary', { headers: { Cookie: cookie } });
  assert.equal(adminAttempt.response.status, 403);

  const orderPayload = {
    orderType: 'delivery',
    customerName: 'Test Customer',
    contactNumber: '03001234567',
    deliveryAddress: 'House 10, Street 2, Chowk Marley',
    voucherCode: 'SLICE20',
    items: [
      {
        menuItemId: 'pz-test',
        quantity: 1,
        customization: {
          type: 'pizza',
          sizeId: 'medium',
          crust: 'cheese_stuffed',
          cheeseLevel: 'extra',
          selectedToppingIds: ['chicken'],
          spiceLevel: 'medium',
          specialInstructions: 'Less spicy',
        },
      },
    ],
  };

  const created = await request('/api/orders', {
    method: 'POST',
    headers: { Cookie: cookie, 'Idempotency-Key': 'test-order-key-123' },
    body: JSON.stringify(orderPayload),
  });
  assert.equal(created.response.status, 201, JSON.stringify(created.body));
  // 1150 medium + 150 stuffed crust + 150 extra cheese + 200 chicken = 1650.
  // 20% promo = 330 discount. Delivery = 150. Total = 1470.
  assert.equal(created.body.order.subtotal, 1650);
  assert.equal(created.body.order.discount, 330);
  assert.equal(created.body.order.deliveryFee, 150);
  assert.equal(created.body.order.total, 1470);

  const duplicate = await request('/api/orders', {
    method: 'POST',
    headers: { Cookie: cookie, 'Idempotency-Key': 'test-order-key-123' },
    body: JSON.stringify(orderPayload),
  });
  assert.equal(duplicate.response.status, 200);
  assert.equal(duplicate.body.duplicate, true);
  assert.equal(duplicate.body.order.id, created.body.order.id);

  const mine = await request('/api/orders/mine', { headers: { Cookie: cookie } });
  assert.equal(mine.body.total, 1);
});

test('admin can login, view summary, and advance order status only forward', async () => {
  const login = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@test.local', password: 'admin-password' }),
  });
  assert.equal(login.response.status, 200);
  const cookie = login.cookie.split(';')[0];

  const summary = await request('/api/admin/summary', { headers: { Cookie: cookie } });
  assert.equal(summary.response.status, 200);
  assert.equal(summary.body.architecture.activeDatabase, 'MongoDB');
  assert.equal(summary.body.orders.totalOrders, 1);

  const orders = await request('/api/admin/orders', { headers: { Cookie: cookie } });
  const orderId = orders.body.orders[0].id;

  const invalidJump = await request(`/api/admin/orders/${orderId}`, {
    method: 'PATCH',
    headers: { Cookie: cookie },
    body: JSON.stringify({ status: 'delivered' }),
  });
  assert.equal(invalidJump.response.status, 400);

  const preparing = await request(`/api/admin/orders/${orderId}`, {
    method: 'PATCH',
    headers: { Cookie: cookie },
    body: JSON.stringify({ status: 'preparing' }),
  });
  assert.equal(preparing.response.status, 200);
  assert.equal(preparing.body.order.status, 'preparing');
});
