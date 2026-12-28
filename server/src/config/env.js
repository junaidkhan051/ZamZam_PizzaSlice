function numberFromEnv(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

function booleanFromEnv(name, fallback) {
  if (process.env[name] === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(process.env[name].trim().toLowerCase());
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  port: numberFromEnv('PORT', 5000),
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.AUTH_COOKIE_NAME || 'zam_zam_auth',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  trustProxy: booleanFromEnv('TRUST_PROXY', false),
  ai: {
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim(),
    openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
    openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  },
  restaurant: {
    name: process.env.RESTAURANT_NAME || 'ZAM ZAM PIZZA SLICE',
    tagline: process.env.RESTAURANT_TAGLINE || 'Freshly Baked. Perfectly Served.',
    location: process.env.RESTAURANT_LOCATION || 'Chowk Marley, Punjab, Pakistan',
    address: process.env.RESTAURANT_ADDRESS || 'Main Commercial Market, Chowk Marley, Punjab, Pakistan',
    city: process.env.RESTAURANT_CITY || 'Chowk Marley',
    phone: process.env.RESTAURANT_PHONE || '+923019522245',
    whatsappPhone: (process.env.RESTAURANT_WHATSAPP_PHONE || '923019522245').replace(/[^0-9]/g, ''),
    openingHours: process.env.RESTAURANT_OPENING_HOURS || '11:00 AM – 02:00 AM (Open 7 Days)',
    timezone: process.env.RESTAURANT_TIMEZONE || 'Asia/Karachi',
    openingHour: numberFromEnv('RESTAURANT_OPENING_HOUR', 11),
    closingHour: numberFromEnv('RESTAURANT_CLOSING_HOUR', 2),
    enforceOrderingHours: booleanFromEnv('ENFORCE_ORDERING_HOURS', true),
    latitude: numberFromEnv('RESTAURANT_LATITUDE', 31.4826),
    longitude: numberFromEnv('RESTAURANT_LONGITUDE', 74.3032),
    deliveryRadiusKm: numberFromEnv('DELIVERY_RADIUS_KM', 8),
  },
};

export function assertServerEnv() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGO_URI');
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    missing.push('JWT_SECRET (minimum 32 characters)');
  }
  if (missing.length > 0) {
    throw new Error(`Missing or invalid environment variables: ${missing.join(', ')}`);
  }
}
