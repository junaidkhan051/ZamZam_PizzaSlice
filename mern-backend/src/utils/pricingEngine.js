export const PRICING_CONFIG = {
  currency: 'PKR',
  minOrder: 400,
  deliveryFee: 150,
  freeDeliveryThreshold: 2500,
};

export const CRUST_PRICES = {
  classic: 0,
  thin: 0,
  cheese_stuffed: 150,
};

export const CHEESE_PRICES = {
  regular: 0,
  extra: 150,
  double: 250,
};

export const TOPPING_PRICES = {
  extra_cheese: 150,
  chicken: 200,
  mushrooms: 120,
  olives: 100,
  jalapenos: 100,
  sweet_corn: 90,
};

export const BURGER_ADDONS = {
  doublePatty: 200,
  extraCheese: 80,
  extraSauce: 50,
};

export const SHAWARMA_ADDONS = {
  extraCheese: 80,
};

export function computeItemPrice(menuItemDoc, inputItem) {
  let unitPrice = menuItemDoc.price;
  const cust = inputItem.customization || {};

  if (menuItemDoc.customizationType === 'pizza' && cust.type === 'pizza') {
    const sizeMatch = (menuItemDoc.availableSizes || []).find((s) => s.id === cust.sizeId);
    if (sizeMatch) unitPrice = sizeMatch.price;
    unitPrice += CRUST_PRICES[cust.crust] || 0;
    unitPrice += CHEESE_PRICES[cust.cheeseLevel] || 0;
    if (Array.isArray(cust.selectedToppingIds)) {
      const unique = Array.from(new Set(cust.selectedToppingIds)).slice(0, 10);
      for (const topId of unique) {
        if (!(topId in TOPPING_PRICES)) {
          throw new Error(`Invalid topping ID: ${topId}`);
        }
        unitPrice += TOPPING_PRICES[topId];
      }
    }
  } else if (menuItemDoc.customizationType === 'burger' && cust.type === 'burger') {
    if (cust.patty === 'double') unitPrice += BURGER_ADDONS.doublePatty;
    if (cust.extraCheese === true) unitPrice += BURGER_ADDONS.extraCheese;
    if (cust.extraSauce === true) unitPrice += BURGER_ADDONS.extraSauce;
  } else if (menuItemDoc.customizationType === 'shawarma' && cust.type === 'shawarma') {
    if (cust.extraCheese === true) unitPrice += SHAWARMA_ADDONS.extraCheese;
  }

  return unitPrice;
}
