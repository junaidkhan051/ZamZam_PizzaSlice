import { env } from '../config/env.js';

export function isOrderingOpen(now = new Date()) {
  if (!env.restaurant.enforceOrderingHours) return true;
  const hourText = new Intl.DateTimeFormat('en-GB', {
    timeZone: env.restaurant.timezone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  const hour = Number(hourText);
  const { openingHour, closingHour } = env.restaurant;
  if (openingHour === closingHour) return true;
  if (openingHour < closingHour) return hour >= openingHour && hour < closingHour;
  return hour >= openingHour || hour < closingHour;
}

export function distanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function publicRestaurantConfig() {
  return {
    name: env.restaurant.name,
    tagline: env.restaurant.tagline,
    location: env.restaurant.location,
    address: env.restaurant.address,
    city: env.restaurant.city,
    phone: env.restaurant.phone,
    whatsappPhone: env.restaurant.whatsappPhone,
    openingHours: env.restaurant.openingHours,
    timezone: env.restaurant.timezone,
    isOrderingOpen: isOrderingOpen(),
    deliveryRadiusKm: env.restaurant.deliveryRadiusKm,
  };
}
