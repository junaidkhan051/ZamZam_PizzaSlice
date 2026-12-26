import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import { Category } from './models/Category.js';
import { MenuItem } from './models/MenuItem.js';
import { Promo } from './models/Promo.js';
import { User } from './models/User.js';

const sampleCategories = [
  { id: 'pizza', name: 'Pizzas', urduName: 'پیزا', icon: '🍕', description: 'Freshly stretched artisan crusts', sortOrder: 0 },
  { id: 'slices', name: 'Pizza Slices', urduName: 'پیزا سلائسز', icon: '🍕', description: 'Giant foldable single slices', sortOrder: 1 },
  { id: 'zinger-burgers', name: 'Zinger Burgers', urduName: 'زنگر برگرز', icon: '🍔', description: 'Crispy fried chicken fillets', sortOrder: 2 },
  { id: 'shawarma', name: 'Shawarma', urduName: 'شوارما', icon: '🌯', description: 'Slow-roasted chicken wrapped in warm pita', sortOrder: 3 },
  { id: 'fries-sides', name: 'Fries & Sides', urduName: 'فرائز اور سائیڈز', icon: '🍟', description: 'Golden fries and loaded sides', sortOrder: 4 },
  { id: 'family-deals', name: 'Family Deals', urduName: 'فیملی ڈیلز', icon: '🎉', description: 'Value bundles for family feasts', sortOrder: 5 },
  { id: 'combo-deals', name: 'Combo Deals', urduName: 'کومبو ڈیلز', icon: '⭐', description: 'Budget meal bundles', sortOrder: 6 },
  { id: 'desserts', name: 'Desserts', urduName: 'میٹھے پکوان', icon: '🍰', description: 'Warm molten lava cake & brownies', sortOrder: 7 },
];

const sampleMenuItems = [
  {
    id: 'pz-special-zam-zam',
    name: 'Special Zam Zam Pizza',
    urduName: 'اسپیشل زم زم پیزا',
    description: 'Loaded with chicken tikka & fajita, sausages, mushrooms, olives, and cheese rim.',
    price: 850,
    category: 'pizza',
    image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800&auto=format&fit=crop&q=80',
    isBestseller: true,
    customizable: true,
    customizationType: 'pizza',
    availableSizes: [
      { id: 'small', label: 'Small (7")', price: 850 },
      { id: 'medium', label: 'Medium (10")', price: 1450 },
      { id: 'large', label: 'Large (13")', price: 2150 },
      { id: 'xlarge', label: 'Extra Large (16")', price: 2950 },
    ],
  },
  {
    id: 'pz-chicken-fajita',
    name: 'Chicken Fajita Pizza',
    urduName: 'چکن فجیتا پیزا',
    description: 'Spiced fajita chicken, bell peppers, onions & mozzarella.',
    price: 650,
    category: 'pizza',
    image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800&auto=format&fit=crop&q=80',
    isBestseller: true,
    customizable: true,
    customizationType: 'pizza',
    availableSizes: [
      { id: 'small', label: 'Small (7")', price: 650 },
      { id: 'medium', label: 'Medium (10")', price: 1150 },
      { id: 'large', label: 'Large (13")', price: 1750 },
      { id: 'xlarge', label: 'Extra Large (16")', price: 2450 },
    ],
  },
  {
    id: 'sl-chicken-fajita',
    name: 'Chicken Fajita Slice',
    urduName: 'چکن فجیتا سلائس',
    description: 'Giant foldable single slice loaded with fajita chicken and melted mozzarella.',
    price: 320,
    category: 'slices',
    image: 'https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?w=800&auto=format&fit=crop&q=80',
    isBestseller: true,
  },
  {
    id: 'zg-classic-zinger',
    name: 'Classic Zinger Burger',
    urduName: 'کلاسک زنگر برگر',
    description: 'Crispy fried chicken breast fillet with garlic mayo and lettuce.',
    price: 450,
    category: 'zinger-burgers',
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop&q=80',
    isBestseller: true,
    customizable: true,
    customizationType: 'burger',
  },
];

const samplePromos = [
  { code: 'SLICE20', discountPercent: 20, freeDelivery: false, minSubtotal: 500, description: '20% off sample discount', isActive: true },
  { code: 'FREEDEL', discountPercent: 0, freeDelivery: true, minSubtotal: 400, description: 'Free Chowk Marley delivery', isActive: true },
];

async function runSeed() {
  await connectDB();

  for (const cat of sampleCategories) {
    await Category.findOneAndUpdate({ id: cat.id }, cat, { upsert: true });
  }
  for (const item of sampleMenuItems) {
    await MenuItem.findOneAndUpdate({ id: item.id }, item, { upsert: true });
  }
  for (const promo of samplePromos) {
    await Promo.findOneAndUpdate({ code: promo.code }, promo, { upsert: true });
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && adminPassword.length >= 8) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await User.findOneAndUpdate(
      { email: adminEmail.toLowerCase() },
      { name: 'Zam Zam Admin', email: adminEmail.toLowerCase(), passwordHash, role: 'admin' },
      { upsert: true }
    );
    console.log(`Seeded admin account: ${adminEmail}`);
  } else {
    console.log('Skipped admin user seed (set ADMIN_EMAIL and ADMIN_PASSWORD >= 8 chars in .env).');
  }

  console.log('MongoDB seed complete.');
  process.exit(0);
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
