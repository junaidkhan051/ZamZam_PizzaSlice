import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError } from './httpError.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const pricingPath = path.resolve(currentDir, '../../../shared/pricing.json');
export const PRICING = JSON.parse(fs.readFileSync(pricingPath, 'utf8'));
export const PRICING_CONFIG = {
  currency: PRICING.currency,
  minOrder: PRICING.minOrder,
  deliveryFee: PRICING.deliveryFee,
  freeDeliveryThreshold: PRICING.freeDeliveryThreshold,
};

const toppingPrices = Object.fromEntries(PRICING.toppings.map((t) => [t.id, t.price]));
const toppingNames = Object.fromEntries(PRICING.toppings.map((t) => [t.id, t.name]));

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export function computeItemPrice(menuItemDoc, inputItem) {
  let unitPrice = menuItemDoc.price;
  const cust = inputItem.customization || {};
  const summaryParts = [];

  if (menuItemDoc.customizationType === 'pizza') {
    if (cust.type !== 'pizza') throw new HttpError(400, `Customization is required for ${menuItemDoc.name}.`);
    const size = (menuItemDoc.availableSizes || []).find((s) => s.id === cust.sizeId);
    if (!size) throw new HttpError(400, `Invalid size for ${menuItemDoc.name}.`);
    unitPrice = size.price;
    summaryParts.push(size.label || size.id);

    if (!(cust.crust in PRICING.crustPrices)) throw new HttpError(400, 'Invalid pizza crust.');
    unitPrice += PRICING.crustPrices[cust.crust];
    summaryParts.push(cust.crust.replace('_', ' '));

    if (!(cust.cheeseLevel in PRICING.cheesePrices)) throw new HttpError(400, 'Invalid cheese level.');
    unitPrice += PRICING.cheesePrices[cust.cheeseLevel];
    summaryParts.push(`${cust.cheeseLevel} cheese`);

    const toppingIds = Array.isArray(cust.selectedToppingIds) ? [...new Set(cust.selectedToppingIds)] : [];
    if (toppingIds.length > 10) throw new HttpError(400, 'Too many pizza toppings.');
    for (const toppingId of toppingIds) {
      if (!(toppingId in toppingPrices)) throw new HttpError(400, `Unknown topping ID: ${toppingId}`);
      unitPrice += toppingPrices[toppingId];
      summaryParts.push(toppingNames[toppingId]);
    }
    if (cust.spiceLevel) summaryParts.push(`Spice: ${String(cust.spiceLevel).toUpperCase()}`);
  } else if (menuItemDoc.customizationType === 'burger' && cust.type === 'burger') {
    if (cust.patty === 'double') { unitPrice += PRICING.burgerAddons.doublePatty; summaryParts.push('Double patty'); }
    if (cust.extraCheese === true) { unitPrice += PRICING.burgerAddons.extraCheese; summaryParts.push('Extra cheese'); }
    if (cust.extraSauce === true) { unitPrice += PRICING.burgerAddons.extraSauce; summaryParts.push('Extra sauce'); }
    if (cust.removeOnions === true) summaryParts.push('No onions');
    if (cust.removeTomatoes === true) summaryParts.push('No tomatoes');
    if (cust.spiceLevel) summaryParts.push(`Spice: ${String(cust.spiceLevel).toUpperCase()}`);
  } else if (menuItemDoc.customizationType === 'shawarma' && cust.type === 'shawarma') {
    if (cust.sauce) summaryParts.push(`${String(cust.sauce).replace('_', ' ')} sauce`);
    if (cust.extraCheese === true) { unitPrice += PRICING.shawarmaAddons.extraCheese; summaryParts.push('Extra cheese'); }
    if (cust.spiceLevel) summaryParts.push(`Spice: ${String(cust.spiceLevel).toUpperCase()}`);
  }

  const specialInstructions = cleanText(cust.specialInstructions, 200);
  if (specialInstructions) summaryParts.push(`Notes: ${specialInstructions}`);

  return {
    unitPrice,
    customizationSummary: summaryParts.join(' · ').slice(0, 500),
    customization: cust && Object.keys(cust).length > 0 ? cust : null,
  };
}

export function calculatePromoDiscount(promo, subtotal) {
  if (!promo || promo.discountPercent <= 0) return 0;
  const raw = Math.round((subtotal * promo.discountPercent) / 100);
  return promo.maxDiscount ? Math.min(raw, promo.maxDiscount) : raw;
}
