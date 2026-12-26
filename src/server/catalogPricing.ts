/**
 * Pure TypeScript authoritative pricing catalog shared by the Express API.
 * Contains zero browser or image asset imports so it runs safely under Node/tsx.
 * All monetary amounts are strictly in Pakistani Rupees (PKR, integer Rs.).
 */

export const RESTAURANT_PRICING_CONFIG = {
  currency: 'PKR',
  minOrder: 400,
  deliveryFee: 150,
  freeDeliveryThreshold: 2500,
  adminEmailDefault: 'unknownjk8356@gmail.com',
} as const;

export const CRUST_PRICES: Record<'classic' | 'thin' | 'cheese_stuffed', number> = {
  classic: 0,
  thin: 0,
  cheese_stuffed: 150,
};

export const CHEESE_PRICES: Record<'regular' | 'extra' | 'double', number> = {
  regular: 0,
  extra: 150,
  double: 250,
};

export const TOPPING_PRICES: Record<string, number> = {
  extra_cheese: 150,
  chicken: 200,
  mushrooms: 120,
  olives: 100,
  jalapenos: 100,
  sweet_corn: 90,
};

export const BURGER_ADDON_PRICES = {
  doublePatty: 200,
  extraCheese: 80,
  extraSauce: 50,
} as const;

export const SHAWARMA_ADDON_PRICES = {
  extraCheese: 80,
} as const;

export interface CatalogPromo {
  code: string;
  discountPercent: number;
  freeDelivery: boolean;
  minSubtotal: number;
  description: string;
  isActive: boolean;
}

export const CATALOG_PROMOS: Record<string, CatalogPromo> = {
  SLICE20: {
    code: 'SLICE20',
    discountPercent: 20,
    freeDelivery: false,
    minSubtotal: 500,
    description: '20% off sample discount on orders of Rs. 500 or more',
    isActive: true,
  },
  FREEDEL: {
    code: 'FREEDEL',
    discountPercent: 0,
    freeDelivery: true,
    minSubtotal: 400,
    description: 'Free Chowk Marley delivery on orders of Rs. 400 or more',
    isActive: true,
  },
};

export interface CatalogPriceEntry {
  id: string;
  name: string;
  category: string;
  basePrice: number;
  customizationType?: 'pizza' | 'burger' | 'shawarma' | 'standard';
  sizePrices?: Record<'small' | 'medium' | 'large' | 'xlarge', number>;
}

export const CATALOG_ITEMS: Record<string, CatalogPriceEntry> = {
  // 1. Pizza
  'pz-chicken-fajita': {
    id: 'pz-chicken-fajita',
    name: 'Chicken Fajita Pizza',
    category: 'pizza',
    basePrice: 650,
    customizationType: 'pizza',
    sizePrices: { small: 650, medium: 1150, large: 1750, xlarge: 2450 },
  },
  'pz-chicken-tikka': {
    id: 'pz-chicken-tikka',
    name: 'Chicken Tikka Pizza',
    category: 'pizza',
    basePrice: 650,
    customizationType: 'pizza',
    sizePrices: { small: 650, medium: 1150, large: 1750, xlarge: 2450 },
  },
  'pz-special-zam-zam': {
    id: 'pz-special-zam-zam',
    name: 'Special Zam Zam Pizza',
    category: 'pizza',
    basePrice: 850,
    customizationType: 'pizza',
    sizePrices: { small: 850, medium: 1450, large: 2150, xlarge: 2950 },
  },
  'pz-chicken-supreme': {
    id: 'pz-chicken-supreme',
    name: 'Chicken Supreme Pizza',
    category: 'pizza',
    basePrice: 700,
    customizationType: 'pizza',
    sizePrices: { small: 700, medium: 1250, large: 1850, xlarge: 2550 },
  },
  'pz-bbq-chicken': {
    id: 'pz-bbq-chicken',
    name: 'BBQ Chicken Pizza',
    category: 'pizza',
    basePrice: 700,
    customizationType: 'pizza',
    sizePrices: { small: 700, medium: 1250, large: 1850, xlarge: 2550 },
  },
  'pz-hot-and-spicy': {
    id: 'pz-hot-and-spicy',
    name: 'Hot & Spicy Pizza',
    category: 'pizza',
    basePrice: 650,
    customizationType: 'pizza',
    sizePrices: { small: 650, medium: 1150, large: 1750, xlarge: 2450 },
  },
  'pz-cheese-lover': {
    id: 'pz-cheese-lover',
    name: 'Cheese Lover Pizza',
    category: 'pizza',
    basePrice: 600,
    customizationType: 'pizza',
    sizePrices: { small: 600, medium: 1050, large: 1600, xlarge: 2250 },
  },
  'pz-pepperoni': {
    id: 'pz-pepperoni',
    name: 'Pepperoni Classic Pizza',
    category: 'pizza',
    basePrice: 750,
    customizationType: 'pizza',
    sizePrices: { small: 750, medium: 1300, large: 1900, xlarge: 2650 },
  },
  'pz-veggie-delight': {
    id: 'pz-veggie-delight',
    name: 'Veggie Delight Pizza',
    category: 'pizza',
    basePrice: 550,
    customizationType: 'pizza',
    sizePrices: { small: 550, medium: 990, large: 1500, xlarge: 2100 },
  },
  'pz-malai-boti': {
    id: 'pz-malai-boti',
    name: 'Malai Boti Pizza',
    category: 'pizza',
    basePrice: 750,
    customizationType: 'pizza',
    sizePrices: { small: 750, medium: 1300, large: 1900, xlarge: 2650 },
  },
  // 2. Slices
  'sl-chicken-fajita': { id: 'sl-chicken-fajita', name: 'Chicken Fajita Slice', category: 'slices', basePrice: 320 },
  'sl-chicken-tikka': { id: 'sl-chicken-tikka', name: 'Chicken Tikka Slice', category: 'slices', basePrice: 300 },
  'sl-cheese-slice': { id: 'sl-cheese-slice', name: 'Cheese Slice', category: 'slices', basePrice: 250 },
  'sl-bbq-chicken': { id: 'sl-bbq-chicken', name: 'BBQ Chicken Slice', category: 'slices', basePrice: 350 },
  'sl-special-zam-zam': { id: 'sl-special-zam-zam', name: 'Special Zam Zam Slice', category: 'slices', basePrice: 400 },
  // 3. Zinger Burgers
  'zg-classic-zinger': { id: 'zg-classic-zinger', name: 'Classic Zinger Burger', category: 'zinger-burgers', basePrice: 450, customizationType: 'burger' },
  'zg-cheese-zinger': { id: 'zg-cheese-zinger', name: 'Cheese Zinger Burger', category: 'zinger-burgers', basePrice: 550, customizationType: 'burger' },
  'zg-double-zinger': { id: 'zg-double-zinger', name: 'Double Zinger Burger', category: 'zinger-burgers', basePrice: 750, customizationType: 'burger' },
  'zg-mighty-zinger': { id: 'zg-mighty-zinger', name: 'Mighty Zinger Burger', category: 'zinger-burgers', basePrice: 850, customizationType: 'burger' },
  // 4. Chicken Burgers
  'ck-classic-chicken': { id: 'ck-classic-chicken', name: 'Classic Chicken Burger', category: 'chicken-burgers', basePrice: 350, customizationType: 'burger' },
  'ck-chicken-cheese': { id: 'ck-chicken-cheese', name: 'Chicken Cheese Burger', category: 'chicken-burgers', basePrice: 450, customizationType: 'burger' },
  'ck-grilled-chicken': { id: 'ck-grilled-chicken', name: 'Grilled Chicken Burger', category: 'chicken-burgers', basePrice: 550, customizationType: 'burger' },
  'ck-double-chicken': { id: 'ck-double-chicken', name: 'Double Chicken Burger', category: 'chicken-burgers', basePrice: 650, customizationType: 'burger' },
  // 5. Beef Burgers
  'bf-classic-beef': { id: 'bf-classic-beef', name: 'Classic Beef Burger', category: 'beef-burgers', basePrice: 550, customizationType: 'burger' },
  'bf-beef-cheese': { id: 'bf-beef-cheese', name: 'Beef Cheese Burger', category: 'beef-burgers', basePrice: 650, customizationType: 'burger' },
  'bf-double-beef': { id: 'bf-double-beef', name: 'Double Beef Burger', category: 'beef-burgers', basePrice: 850, customizationType: 'burger' },
  'bf-special-beef': { id: 'bf-special-beef', name: 'Special Zam Zam Beef Burger', category: 'beef-burgers', basePrice: 950, customizationType: 'burger' },
  // 6. Shawarma
  'sh-chicken-shawarma': { id: 'sh-chicken-shawarma', name: 'Chicken Shawarma', category: 'shawarma', basePrice: 300, customizationType: 'shawarma' },
  'sh-special-shawarma': { id: 'sh-special-shawarma', name: 'Special Shawarma', category: 'shawarma', basePrice: 400, customizationType: 'shawarma' },
  'sh-cheese-shawarma': { id: 'sh-cheese-shawarma', name: 'Cheese Shawarma', category: 'shawarma', basePrice: 450, customizationType: 'shawarma' },
  // 7. Wraps & Rolls
  'wr-chicken-mayo-roll': { id: 'wr-chicken-mayo-roll', name: 'Chicken Mayo Roll', category: 'wraps-rolls', basePrice: 350, customizationType: 'shawarma' },
  'wr-chicken-tikka-roll': { id: 'wr-chicken-tikka-roll', name: 'Chicken Tikka Roll', category: 'wraps-rolls', basePrice: 400, customizationType: 'shawarma' },
  'wr-zinger-wrap': { id: 'wr-zinger-wrap', name: 'Zinger Wrap', category: 'wraps-rolls', basePrice: 500, customizationType: 'shawarma' },
  'wr-bbq-chicken-wrap': { id: 'wr-bbq-chicken-wrap', name: 'BBQ Chicken Wrap', category: 'wraps-rolls', basePrice: 550, customizationType: 'shawarma' },
  // 8. Sandwiches
  'sw-club-sandwich': { id: 'sw-club-sandwich', name: 'Club Sandwich', category: 'sandwiches', basePrice: 500 },
  'sw-chicken-cheese': { id: 'sw-chicken-cheese', name: 'Chicken Cheese Sandwich', category: 'sandwiches', basePrice: 450 },
  'sw-grilled-chicken': { id: 'sw-grilled-chicken', name: 'Grilled Chicken Panini Sandwich', category: 'sandwiches', basePrice: 550 },
  // 9. Fries & Sides
  'fr-regular-fries': { id: 'fr-regular-fries', name: 'Regular Fries', category: 'fries-sides', basePrice: 200 },
  'fr-large-fries': { id: 'fr-large-fries', name: 'Large Fries', category: 'fries-sides', basePrice: 350 },
  'fr-loaded-fries': { id: 'fr-loaded-fries', name: 'Loaded Pizza Fries', category: 'fries-sides', basePrice: 550 },
  'fr-cheese-fries': { id: 'fr-cheese-fries', name: 'Cheese Fries', category: 'fries-sides', basePrice: 450 },
  'fr-chicken-nuggets': { id: 'fr-chicken-nuggets', name: 'Chicken Nuggets (6 Pcs)', category: 'fries-sides', basePrice: 450 },
  'fr-garlic-bread': { id: 'fr-garlic-bread', name: 'Garlic Bread (4 Pcs)', category: 'fries-sides', basePrice: 300 },
  'fr-chicken-wings': { id: 'fr-chicken-wings', name: 'Spicy BBQ Chicken Wings (6 Pcs)', category: 'fries-sides', basePrice: 650 },
  'fr-mozzarella-sticks': { id: 'fr-mozzarella-sticks', name: 'Mozzarella Sticks (4 Pcs)', category: 'fries-sides', basePrice: 550 },
  // 10. Pasta
  'ps-alfredo-pasta': { id: 'ps-alfredo-pasta', name: 'Fettuccine Alfredo Pasta', category: 'pasta', basePrice: 750 },
  'ps-chicken-creamy': { id: 'ps-chicken-creamy', name: 'Chicken Creamy Pasta', category: 'pasta', basePrice: 850 },
  'ps-spicy-chicken': { id: 'ps-spicy-chicken', name: 'Spicy Red Sauce Chicken Pasta', category: 'pasta', basePrice: 800 },
  // 11. Fried Chicken
  'fc-crispy-2pcs': { id: 'fc-crispy-2pcs', name: 'Crispy Fried Chicken (2 Pcs)', category: 'fried-chicken', basePrice: 450 },
  'fc-crispy-4pcs': { id: 'fc-crispy-4pcs', name: 'Crispy Fried Chicken (4 Pcs)', category: 'fried-chicken', basePrice: 850 },
  'fc-hot-shots': { id: 'fc-hot-shots', name: 'Chicken Hot Shots (10 Pcs)', category: 'fried-chicken', basePrice: 420 },
  'fc-tenders-5pcs': { id: 'fc-tenders-5pcs', name: 'Crispy Chicken Tenders (5 Pcs)', category: 'fried-chicken', basePrice: 520 },
  // 12. Family Deals
  'dl-family-pizza': { id: 'dl-family-pizza', name: 'Family Pizza Deal (Deal 3)', category: 'family-deals', basePrice: 3499 },
  'dl-zam-zam-special': { id: 'dl-zam-zam-special', name: 'Zam Zam Special Deal (Deal 5)', category: 'family-deals', basePrice: 4499 },
  'dl-mega-family-feast': { id: 'dl-mega-family-feast', name: 'Mega Chowk Party Feast', category: 'family-deals', basePrice: 3850 },
  // 13. Combo Deals
  'dl-student-deal': { id: 'dl-student-deal', name: 'Student Deal (Deal 1)', category: 'combo-deals', basePrice: 650 },
  'dl-pizza-lover': { id: 'dl-pizza-lover', name: 'Pizza Lover Deal (Deal 2)', category: 'combo-deals', basePrice: 1350 },
  'dl-burger-combo': { id: 'dl-burger-combo', name: 'Burger Combo (Deal 4)', category: 'combo-deals', basePrice: 1499 },
  'dl-slice-sip-combo': { id: 'dl-slice-sip-combo', name: 'Twin Slice & Sip Deal', category: 'combo-deals', basePrice: 850 },
  // 14. Beverages
  'bv-soft-drink-345': { id: 'bv-soft-drink-345', name: 'Soft Drink (345ml)', category: 'beverages', basePrice: 100 },
  'bv-soft-drink-500': { id: 'bv-soft-drink-500', name: 'Soft Drink (500ml)', category: 'beverages', basePrice: 130 },
  'bv-soft-drink-15l': { id: 'bv-soft-drink-15l', name: 'Soft Drink (1.5 Litre)', category: 'beverages', basePrice: 220 },
  'bv-mineral-water': { id: 'bv-mineral-water', name: 'Mineral Water (500ml)', category: 'beverages', basePrice: 80 },
  'bv-fresh-lime': { id: 'bv-fresh-lime', name: 'Fresh Lime 7Up', category: 'beverages', basePrice: 180 },
  'bv-mint-margarita': { id: 'bv-mint-margarita', name: 'Chilled Mint Margarita', category: 'beverages', basePrice: 250 },
  // 15. Desserts
  'ds-chocolate-brownie': { id: 'ds-chocolate-brownie', name: 'Warm Chocolate Fudge Brownie', category: 'desserts', basePrice: 350 },
  'ds-lava-cake': { id: 'ds-lava-cake', name: 'Molten Chocolate Lava Cake', category: 'desserts', basePrice: 450 },
  'ds-ice-cream-sundae': { id: 'ds-ice-cream-sundae', name: 'Ice Cream Sundae', category: 'desserts', basePrice: 300 },
};

export interface ValidatedItemInput {
  menuItemId: string;
  quantity: number;
  customization?: {
    type?: 'pizza' | 'burger' | 'shawarma';
    sizeId?: 'small' | 'medium' | 'large' | 'xlarge';
    crust?: 'classic' | 'thin' | 'cheese_stuffed';
    cheeseLevel?: 'regular' | 'extra' | 'double';
    selectedToppingIds?: string[];
    patty?: 'single' | 'double';
    extraCheese?: boolean;
    extraSauce?: boolean;
    summary?: string;
  };
}

export interface ValidatedOrderItemResult {
  menuItemId: string;
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  customizationSummary: string;
}

export interface PromoValidationResult {
  valid: boolean;
  code?: string;
  discountPercent: number;
  freeDelivery: boolean;
  discountAmount: number;
  description?: string;
  reason?: string;
}

export function validatePromoCode(rawCode: string | undefined | null, subtotal: number): PromoValidationResult {
  const code = (rawCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, discountPercent: 0, freeDelivery: false, discountAmount: 0, reason: 'Please enter a promo code.' };
  }
  const promo = CATALOG_PROMOS[code];
  if (!promo || !promo.isActive) {
    return { valid: false, discountPercent: 0, freeDelivery: false, discountAmount: 0, reason: 'Invalid or inactive promo code. Try SLICE20 or FREEDEL.' };
  }
  if (subtotal < promo.minSubtotal) {
    return {
      valid: false,
      code: promo.code,
      discountPercent: 0,
      freeDelivery: false,
      discountAmount: 0,
      reason: `Code ${promo.code} requires a minimum subtotal of Rs. ${promo.minSubtotal.toLocaleString('en-PK')}.`,
    };
  }
  const discountAmount = promo.discountPercent > 0 ? Math.round((subtotal * promo.discountPercent) / 100) : 0;
  return {
    valid: true,
    code: promo.code,
    discountPercent: promo.discountPercent,
    freeDelivery: promo.freeDelivery,
    discountAmount,
    description: promo.description,
  };
}

export function computeAuthoritativeLineItem(input: ValidatedItemInput): { ok: true; item: ValidatedOrderItemResult } | { ok: false; error: string } {
  const catalogItem = CATALOG_ITEMS[input.menuItemId];
  if (!catalogItem) {
    return { ok: false, error: `Unknown or non-catalog menu item: ${input.menuItemId}` };
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 25) {
    return { ok: false, error: `Invalid quantity for ${catalogItem.name}. Must be an integer between 1 and 25.` };
  }

  let unitPrice = catalogItem.basePrice;
  const cust = input.customization;

  if (catalogItem.customizationType === 'pizza' && cust?.type === 'pizza') {
    const sizeId = cust.sizeId && catalogItem.sizePrices?.[cust.sizeId] ? cust.sizeId : 'medium';
    unitPrice = catalogItem.sizePrices?.[sizeId] ?? catalogItem.basePrice;

    const crust = cust.crust && cust.crust in CRUST_PRICES ? cust.crust : 'classic';
    unitPrice += CRUST_PRICES[crust];

    const cheese = cust.cheeseLevel && cust.cheeseLevel in CHEESE_PRICES ? cust.cheeseLevel : 'regular';
    unitPrice += CHEESE_PRICES[cheese];

    if (Array.isArray(cust.selectedToppingIds)) {
      const uniqueToppings = Array.from(new Set(cust.selectedToppingIds)).slice(0, 10);
      for (const topId of uniqueToppings) {
        if (!(topId in TOPPING_PRICES)) {
          return { ok: false, error: `Unknown topping ID: ${topId}` };
        }
        unitPrice += TOPPING_PRICES[topId];
      }
    }
  } else if (catalogItem.customizationType === 'burger' && cust?.type === 'burger') {
    if (cust.patty === 'double') unitPrice += BURGER_ADDON_PRICES.doublePatty;
    if (cust.extraCheese === true) unitPrice += BURGER_ADDON_PRICES.extraCheese;
    if (cust.extraSauce === true) unitPrice += BURGER_ADDON_PRICES.extraSauce;
  } else if (catalogItem.customizationType === 'shawarma' && cust?.type === 'shawarma') {
    if (cust.extraCheese === true) unitPrice += SHAWARMA_ADDON_PRICES.extraCheese;
  }

  const totalPrice = unitPrice * input.quantity;
  const cleanSummary = typeof cust?.summary === 'string' ? cust.summary.slice(0, 240) : '';

  return {
    ok: true,
    item: {
      menuItemId: catalogItem.id,
      name: catalogItem.name,
      category: catalogItem.category,
      quantity: input.quantity,
      unitPrice,
      totalPrice,
      customizationSummary: cleanSummary,
    },
  };
}
