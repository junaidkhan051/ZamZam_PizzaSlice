import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from './config/db.js';
import { Category } from './models/Category.js';
import { MenuItem } from './models/MenuItem.js';
import { Promo } from './models/Promo.js';
import { User } from './models/User.js';
import { StaffMember } from './models/StaffMember.js';
import { Expense } from './models/Expense.js';
import { BudgetSettings } from './models/BudgetSettings.js';
import { Supplier } from './models/Supplier.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(currentDir, 'seed/catalog.json'), 'utf8'));
const forceCatalog = process.argv.includes('--force') || process.env.SEED_FORCE_CATALOG === 'true';

const promos = [
  { code: 'SLICE20', discountPercent: 20, freeDelivery: false, minSubtotal: 500, maxDiscount: 1000, description: '20% off on orders of Rs. 500 or more', isActive: true },
  { code: 'FREEDEL', discountPercent: 0, freeDelivery: true, minSubtotal: 400, description: 'Free Chowk Marley delivery on orders of Rs. 400 or more', isActive: true },
];

async function upsertMany(model, records, key) {
  if (records.length === 0) return;
  await model.bulkWrite(records.map((record) => ({
    updateOne: {
      filter: { [key]: record[key] },
      update: forceCatalog ? { $set: record } : { $setOnInsert: record },
      upsert: true,
    },
  })));
}

async function runSeed() {
  await connectDB();
  await upsertMany(Category, catalog.categories, 'id');
  await upsertMany(MenuItem, catalog.menuItems, 'id');
  await upsertMany(Promo, promos, 'code');

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && adminPassword.length >= 8) {
    const existing = await User.findOne({ email: adminEmail });
    if (!existing) {
      await User.create({
        name: process.env.ADMIN_NAME || 'Zam Zam Admin',
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPassword, 12),
        role: 'admin',
      });
      console.log(`Seeded admin account: ${adminEmail}`);
    } else if (process.env.SEED_RESET_ADMIN === 'true') {
      existing.name = process.env.ADMIN_NAME || existing.name;
      existing.passwordHash = await bcrypt.hash(adminPassword, 12);
      existing.role = 'admin';
      existing.isActive = true;
      existing.tokenVersion = (existing.tokenVersion || 0) + 1;
      await existing.save();
      console.log(`Reset admin account: ${adminEmail}`);
    } else {
      console.log(`Admin account already exists; password was not changed: ${adminEmail}`);
    }
  } else {
    console.log('Skipped admin seed. Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 8 characters) in .env.');
  }

  const managerEmail = process.env.MANAGER_EMAIL?.trim().toLowerCase();
  const managerPassword = process.env.MANAGER_PASSWORD;
  if (managerEmail && managerPassword && managerPassword.length >= 8) {
    const existingManager = await User.findOne({ email: managerEmail });
    if (!existingManager) {
      await User.create({
        name: process.env.MANAGER_NAME || 'Zam Zam Manager',
        email: managerEmail,
        passwordHash: await bcrypt.hash(managerPassword, 12),
        role: 'manager',
      });
      console.log(`Seeded manager account: ${managerEmail}`);
    } else if (process.env.SEED_RESET_ADMIN === 'true') {
      existingManager.name = process.env.MANAGER_NAME || existingManager.name;
      existingManager.passwordHash = await bcrypt.hash(managerPassword, 12);
      existingManager.role = 'manager';
      existingManager.isActive = true;
      existingManager.tokenVersion = (existingManager.tokenVersion || 0) + 1;
      await existingManager.save();
      console.log(`Reset manager account: ${managerEmail}`);
    }
  }

  await BudgetSettings.findOneAndUpdate(
    { key: 'restaurant_budget' },
    { $setOnInsert: { key: 'restaurant_budget', dailyBudget: 15000, weeklyBudget: 90000, monthlyBudget: 350000 } },
    { upsert: true }
  );

  if ((await StaffMember.countDocuments()) === 0) {
    await StaffMember.insertMany([
      { name: 'Usman Tariq', role: 'manager', phone: '03001112233', shift: 'full_day', monthlySalary: 55000, status: 'active' },
      { name: 'Bilal Ahmed', role: 'chef', phone: '03012223344', shift: 'evening', monthlySalary: 45000, status: 'active' },
      { name: 'Hamza Raza', role: 'chef', phone: '03023334455', shift: 'morning', monthlySalary: 42000, status: 'active' },
      { name: 'Saad Ali', role: 'rider', phone: '03034445566', shift: 'evening', monthlySalary: 28000, status: 'active' },
      { name: 'Zainab Bibi', role: 'cashier', phone: '03045556677', shift: 'full_day', monthlySalary: 32000, status: 'active' },
    ]);
  }

  if ((await Expense.countDocuments()) === 0) {
    await Expense.insertMany([
      { title: 'Mozzarella Cheese & Flour Stock', category: 'ingredients', amount: 8500, paymentMethod: 'cash', notes: 'Daily kitchen supply' },
      { title: 'Pizza Boxes & Foil Packaging', category: 'packaging', amount: 2400, paymentMethod: 'cash', notes: '500 medium/large boxes' },
      { title: 'Commercial Gas & Electricity', category: 'utilities', amount: 4200, paymentMethod: 'bank', notes: 'Oven & freezer usage' },
    ]);
  }

  if ((await Supplier.countDocuments()) === 0) {
    await Supplier.insertMany([
      { name: 'Lahore Dairy & Cheese Co.', contactPerson: 'Tariq Mahmood', phone: '03009876543', category: 'ingredients', address: 'Badami Bagh, Lahore' },
      { name: 'Al-Noor Packaging Works', contactPerson: 'Kamran Sheikh', phone: '03214567890', category: 'packaging', address: 'Urdu Bazar, Lahore' },
    ]);
  }

  console.log(`MongoDB seed complete: ${catalog.categories.length} categories, ${catalog.menuItems.length} menu items, ${promos.length} promos.`);
  console.log(forceCatalog ? 'Catalog records were force-updated.' : 'Existing catalog records were preserved. Use npm run seed:force to overwrite them.');
}

runSeed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
