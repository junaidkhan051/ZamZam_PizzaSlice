import { env } from '../config/env.js';

export function getActiveAiProvider() {
  if (env.ai.geminiApiKey) return 'gemini';
  if (env.ai.openaiApiKey) return 'openai';
  return 'built-in';
}

export async function callExternalLLM({ systemPrompt, userPrompt, maxTokens = 450 }) {
  if (env.ai.geminiApiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.ai.geminiModel)}:generateContent?key=${encodeURIComponent(env.ai.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.5, maxOutputTokens: maxTokens },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
        if (text) return { text, provider: `gemini (${env.ai.geminiModel})` };
      }
    } catch {
      // Fall back to built-in engine
    }
  }

  if (env.ai.openaiApiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.ai.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: env.ai.openaiModel,
          temperature: 0.5,
          max_tokens: maxTokens,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return { text, provider: `openai (${env.ai.openaiModel})` };
      }
    } catch {
      // Fall back to built-in engine
    }
  }

  return null;
}

export function pickMenuRecommendations(message, menuItems) {
  const q = message.toLowerCase();
  const budgetMatch = q.match(/(?:under|below|less than|budget|rs\.?|pkr)\s*(\d{3,5})/i) || q.match(/(\d{3,5})\s*(?:rs|pkr)/i);
  const maxPrice = budgetMatch ? Number(budgetMatch[1]) : null;

  const categoryKeywords = [
    { cat: 'pizza', words: ['pizza', 'pizzas', 'پیزا', 'tikka', 'fajita', 'pepperoni', 'crown'] },
    { cat: 'slices', words: ['slice', 'slices', 'سلائس'] },
    { cat: 'zinger-burgers', words: ['zinger', 'زنگر'] },
    { cat: 'beef-burgers', words: ['beef', 'بیف'] },
    { cat: 'chicken-burgers', words: ['burger', 'burgers', 'برگر'] },
    { cat: 'shawarma', words: ['shawarma', 'شوارما'] },
    { cat: 'wraps-rolls', words: ['wrap', 'roll', 'paratha', 'رول'] },
    { cat: 'pasta', words: ['pasta', 'alfredo', 'پاستا'] },
    { cat: 'fries-sides', words: ['fries', 'loaded', 'wings', 'nuggets', 'فرائز'] },
    { cat: 'fried-chicken', words: ['broast', 'fried chicken', 'چکن'] },
    { cat: 'family-deals', words: ['family', 'party', 'فیملی'] },
    { cat: 'combo-deals', words: ['deal', 'combo', 'ڈیل'] },
    { cat: 'beverages', words: ['drink', 'cola', 'juice', 'shake', 'cold', 'ڈرنک'] },
    { cat: 'desserts', words: ['dessert', 'cake', 'brownie', 'ice', 'میٹھا'] },
  ];

  const matchedCats = categoryKeywords.filter((g) => g.words.some((w) => q.includes(w))).map((g) => g.cat);
  const wantsSpicy = q.includes('spicy') || q.includes('hot') || q.includes('تیز') || q.includes('مسالہ');
  const wantsVeg = q.includes('veg') || q.includes('vegetarian') || q.includes('سبزی');
  const wantsBest = q.includes('best') || q.includes('popular') || q.includes('recommend') || q.includes('special') || q.includes('مشہور');

  const scored = menuItems
    .filter((item) => item.isAvailable !== false)
    .map((item) => {
      let score = item.isBestseller ? 3 : 0;
      if (matchedCats.includes(item.category)) score += 8;
      if (wantsSpicy && item.isSpicy) score += 5;
      if (wantsVeg && item.isVegetarian) score += 6;
      if (wantsBest && item.isBestseller) score += 4;
      if (maxPrice !== null) {
        if (item.price <= maxPrice) score += 5;
        else score -= 10;
      }
      const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
      for (const t of tokens) {
        if (item.name.toLowerCase().includes(t) || item.description.toLowerCase().includes(t)) {
          score += 4;
        }
      }
      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return menuItems.filter((m) => m.isAvailable !== false && m.isBestseller).slice(0, 3);
  }
  return scored.slice(0, 3).map((s) => s.item);
}

export function buildSmartCustomerReply({ message, language, menuItems, promos }) {
  const q = message.toLowerCase();
  const isUr = language === 'ur';
  const recs = pickMenuRecommendations(message, menuItems);

  if (q.includes('promo') || q.includes('voucher') || q.includes('discount') || q.includes('code') || q.includes('کوڈ') || q.includes('ڈسکاؤنٹ')) {
    const promoText = promos.length
      ? promos.map((p) => `• ${p.code}: ${p.description}`).join('\n')
      : isUr ? 'فی الحال کوئی پرومو کوڈ فعال نہیں ہے۔' : 'No active promo codes right now.';
    return {
      reply: isUr
        ? `دستیاب پرومو کوڈز:\n${promoText}`
        : `Here are our active promo codes you can apply at checkout:\n${promoText}`,
      recommendedItems: recs,
    };
  }

  if (q.includes('hour') || q.includes('open') || q.includes('time') || q.includes('timing') || q.includes('delivery') || q.includes('اوقات')) {
    return {
      reply: isUr
        ? `ہمارے اوقاتِ کار ${env.restaurant.openingHours} ہیں۔ ڈیلیوری ${env.restaurant.deliveryRadiusKm} کلومیٹر کے اندر دستیاب ہے۔`
        : `We are open ${env.restaurant.openingHours} (${env.restaurant.location}). Delivery is available within ${env.restaurant.deliveryRadiusKm} km.`,
      recommendedItems: recs,
    };
  }

  if (recs.length > 0) {
    const listText = recs
      .map((r) => `• ${r.name} — Rs. ${r.price}`)
      .join('\n');
    return {
      reply: isUr
        ? `آپ کے لیے بہترین تجاویز:\n${listText}\nآپ نیچے دیے گئے کارڈز سے براہِ راست کارٹ میں شامل کر سکتے ہیں۔`
        : `Here are my top picks for you from our live menu:\n${listText}\nYou can add any of them directly to your cart below!`,
      recommendedItems: recs,
    };
  }

  return {
    reply: isUr
      ? 'خوش آمدید! مجھ سے پیزا، برگر، ڈیلز، بجٹ (مثلاً 1500 سے کم)، یا پرومو کوڈز کے بارے میں پوچھیں۔'
      : 'Welcome to Zam Zam Pizza Slice! Ask me for recommendations by craving, spicy/veg preference, budget (e.g. "under 1200"), or active promo codes.',
    recommendedItems: [],
  };
}

export function buildSmartManagerInsights({ question, snapshot }) {
  const alerts = [];
  const recommendations = [];

  if (snapshot.inventory.outOfStockItems > 0) {
    alerts.push(`${snapshot.inventory.outOfStockItems} menu item(s) are currently out of stock or unavailable.`);
    recommendations.push('Restock out-of-stock items or mark them available in Items & Stock to avoid missed sales.');
  }
  if (snapshot.inventory.lowStockItems > 0) {
    alerts.push(`${snapshot.inventory.lowStockItems} item(s) are running low on stock.`);
    recommendations.push(`Prioritize restocking: ${snapshot.inventory.lowStockNames.slice(0, 5).join(', ')}.`);
  }
  if (snapshot.budget.dailyBudget > 0 && snapshot.expenses.daily > snapshot.budget.dailyBudget) {
    alerts.push(`Daily expenses (Rs. ${snapshot.expenses.daily}) exceeded today's budget (Rs. ${snapshot.budget.dailyBudget}).`);
  }
  if (snapshot.budget.monthlyBudget > 0 && snapshot.expenses.monthly > snapshot.budget.monthlyBudget * 0.85) {
    alerts.push(`Monthly expenses reached ${Math.round((snapshot.expenses.monthly / snapshot.budget.monthlyBudget) * 100)}% of monthly budget.`);
    recommendations.push('Review top expense categories (ingredients/utilities) and tighten daily spend.');
  }
  if (snapshot.profit.monthly < 0) {
    alerts.push(`Monthly net profit is currently negative (Rs. ${snapshot.profit.monthly}).`);
    recommendations.push('Promote high-margin combo/family deals and review ingredient waste.');
  } else {
    recommendations.push(`Healthy monthly net profit of Rs. ${snapshot.profit.monthly}. Focus on top-selling items and fast delivery times.`);
  }

  let answer = '';
  const q = (question || '').toLowerCase();
  if (q.includes('profit') || q.includes('sale') || q.includes('revenue')) {
    answer = `Daily Sales: Rs. ${snapshot.sales.daily.revenue} (${snapshot.sales.daily.validOrders} orders) | Weekly Sales: Rs. ${snapshot.sales.weekly.revenue} | Monthly Sales: Rs. ${snapshot.sales.monthly.revenue}. Net Monthly Profit: Rs. ${snapshot.profit.monthly}.`;
  } else if (q.includes('stock') || q.includes('item') || q.includes('inventory')) {
    answer = `You have ${snapshot.inventory.totalItems} total menu items: ${snapshot.inventory.availableItems} available, ${snapshot.inventory.lowStockItems} low stock, and ${snapshot.inventory.outOfStockItems} out of stock (${snapshot.inventory.totalRemainingUnits} total units remaining).`;
  } else if (q.includes('expense') || q.includes('budget') || q.includes('spend')) {
    answer = `Expenses — Today: Rs. ${snapshot.expenses.daily} / Rs. ${snapshot.budget.dailyBudget} | Week: Rs. ${snapshot.expenses.weekly} / Rs. ${snapshot.budget.weeklyBudget} | Month: Rs. ${snapshot.expenses.monthly} / Rs. ${snapshot.budget.monthlyBudget}.`;
  } else if (q.includes('staff') || q.includes('payroll') || q.includes('salary')) {
    answer = `Active Staff: ${snapshot.staff.activeStaff} of ${snapshot.staff.totalStaff} total members. Monthly active payroll is Rs. ${snapshot.staff.totalMonthlyPayroll}.`;
  } else {
    answer = `Operations Summary: Today's sales are Rs. ${snapshot.sales.daily.revenue} against Rs. ${snapshot.expenses.daily} expenses. Monthly profit is Rs. ${snapshot.profit.monthly}. ${snapshot.inventory.lowStockItems} items need restocking soon.`;
  }

  return { answer, alerts, recommendations };
}

