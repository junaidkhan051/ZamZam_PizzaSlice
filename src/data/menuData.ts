import pricing from '../../shared/pricing.json';
import type { PizzaTopping, RestaurantInfo } from '../types/pizza';

export const PRICING = pricing;

export const DEFAULT_RESTAURANT_INFO: RestaurantInfo = {
  name: 'ZAM ZAM PIZZA SLICE',
  tagline: 'Freshly Baked. Perfectly Served.',
  location: 'Chowk Marley, Punjab, Pakistan',
  address: 'Main Commercial Market, Chowk Marley, Punjab, Pakistan',
  city: 'Chowk Marley',
  phone: '',
  whatsappPhone: '',
  openingHours: '11:00 AM – 02:00 AM (Open 7 Days)',
  minOrder: pricing.minOrder,
  deliveryFee: pricing.deliveryFee,
  freeDeliveryThreshold: pricing.freeDeliveryThreshold,
  timezone: 'Asia/Karachi',
  isOrderingOpen: true,
  deliveryRadiusKm: 8,
};

// Backwards-compatible name for UI components. Live values are loaded from
// GET /api/config in App and passed to checkout/admin components.
export const RESTAURANT_INFO = DEFAULT_RESTAURANT_INFO;

export const FALLBACK_IMAGES = {
  pizza: '/images/hero-pizza.jpg',
  slices: '/images/pizza-slice.jpg',
  burger: '/images/zinger-burger.jpg',
  shawarma: '/images/chicken-shawarma.jpg',
  fries: '/images/loaded-fries.jpg',
  pasta: '/images/hero-pizza.jpg',
  chicken: '/images/zinger-burger.jpg',
  drink: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=800&auto=format&fit=crop&q=80',
  dessert: '/images/lava-dessert.jpg',
};

export const PIZZA_TOPPINGS = pricing.toppings as PizzaTopping[];
