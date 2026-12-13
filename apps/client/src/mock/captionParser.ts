import type { ServiceMode } from '../domain/types';

/**
 * Reads an Instagram / TikTok caption and works out what is being sold. This is a stand-in for the
 * LLM extraction step (Gemini) in the backend spec: it classifies the post as a SERVICE, STAY or
 * PRODUCT and pulls out the price, duration and home-service travel fee.
 */

export interface ParsedCaption {
  type: 'SERVICE' | 'STAY' | 'PRODUCT';
  title: string;
  price: number | null;
  durationMinutes: number | null;
  mode: ServiceMode;
  homeFee: number;
  categoryId: string;
}

const toNaira = (raw: string, k?: string) => {
  const n = parseFloat(raw.replace(/,/g, ''));
  return Number.isNaN(n) ? null : k ? n * 1000 : n;
};

export function parseCaption(caption: string): ParsedCaption {
  let text = caption.replace(/\s+/g, ' ').trim();
  const lower = text.toLowerCase();

  // ---- home-service travel fee: "(+₦3,000 travel)", "home service +₦2,500", "travel fee ₦3000"
  let homeFee = 0;
  const travel =
    text.match(/\+\s*₦\s?([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:travel|transport)?/i) ??
    text.match(/(?:home (?:service|call|visit)|travel(?: fee)?)[^₦\n]{0,30}₦\s?([\d,]+(?:\.\d+)?)\s*(k)?/i);
  if (travel) {
    homeFee = toNaira(travel[1], travel[2]) ?? 0;
    text = text.replace(travel[0], ' ');
  }

  // ---- price: the first remaining naira amount
  const priceMatch = text.match(/₦\s?([\d,]+(?:\.\d+)?)\s*(k)?/i) ?? text.match(/\b(?:ngn|n)\s?([\d,]{3,})\b/i);
  const price = priceMatch ? toNaira(priceMatch[1], priceMatch[2]) : null;

  // ---- duration: "takes 3 hours", "45 mins", "2hrs"
  let durationMinutes: number | null = null;
  const hr = lower.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/);
  const mn = lower.match(/(\d+)\s*(?:mins?|minutes?)\b/);
  if (hr) durationMinutes = Math.round(parseFloat(hr[1]) * 60);
  else if (mn) durationMinutes = parseInt(mn[1], 10);

  // ---- what kind of thing is it?
  const stayWords = /\b(per night|a night|night|suite|short-?let|hotel room|room rate|lounge table|vip table|table reservation|rooftop)\b/;
  const serviceWords = /\b(book|booking|appointment|braid|braids|makeup|make-up|lash|nails|manicure|pedicure|haircut|fade|barb|shave|retwist|massage|session|consultation|home service|home call|home visit|we come to you|puncture|vulcani[sz]|alignment|design session|logo|branding)\b/;
  let type: ParsedCaption['type'] = 'PRODUCT';
  if (stayWords.test(lower)) type = 'STAY';
  else if (serviceWords.test(lower) || durationMinutes != null || homeFee > 0) type = 'SERVICE';

  // ---- fulfilment mode
  const hasHome = /home service|home call|home visit|we come to you|come to you|mobile (?:crew|service)|at your (?:location|home)/.test(lower) || homeFee > 0;
  const hasShop = /visit (?:our|the|us)|in-?shop|walk[- ]?in|(?:in|at) our (?:studio|shop|salon)/.test(lower);
  const homeOnly = /we come to you|mobile (?:crew|service)/.test(lower);
  let mode: ServiceMode = 'IN_SHOP';
  if (type === 'STAY') mode = 'STAY';
  else if (type === 'SERVICE' && hasHome) mode = hasShop ? 'BOTH' : homeOnly ? 'HOME_CALL' : 'BOTH';
  if (type === 'SERVICE' && mode !== 'IN_SHOP' && homeFee === 0) homeFee = 2000;

  // ---- category
  const has = (re: RegExp) => re.test(lower);
  let categoryId = 'electronics';
  if (type === 'STAY') categoryId = has(/lounge|table|rooftop|bar/) ? 'bar_lounges' : 'hotels';
  else if (type === 'SERVICE') {
    categoryId = has(/braid|makeup|make-up|lash|nail|manicure|pedicure|hair|wig|glam|bridal|salon/) ? 'beauty_studios'
      : has(/fade|barb|beard|shave|retwist|dread|haircut/) ? 'barber_shop'
      : has(/puncture|tyre|tire|vulcani|alignment|wheel/) ? 'vulcanizers'
      : has(/logo|print|design|banner|brand|flyer|packag/) ? 'design_print'
      : 'beauty_studios';
  } else {
    categoryId = has(/iphone|phone|case|charger|earbud|airpod|screen|samsung|tecno|infinix/) ? 'phones_accessories'
      : has(/jollof|rice|suya|shawarma|chicken|soup|food|meal|pizza|burger/) ? 'restaurants'
      : has(/dress|ankara|shoe|sneaker|bag|native|shirt|jeans|fashion|gown/) ? 'boutique'
      : has(/garri|beans|yam|palm oil|crayfish|plantain/) ? 'foodstuff_vendors'
      : has(/tomato|vegetable|fruit|egg|fresh|grocer/) ? 'groceries_stores'
      : has(/noodle|milk|sugar|detergent|toiletr|provision/) ? 'provision_stores'
      : 'electronics';
  }

  // ---- title: the first sentence, minus the price and promo words
  const first = caption.split(/[.!\n]/)[0] ?? caption;
  let title = first
    .replace(/₦\s?[\d,]+(?:\.\d+)?\s*k?/gi, '')
    .replace(/[^\p{L}\p{N}\s&'+\-/]/gu, ' ')
    .replace(/\b(fresh arrival|new arrival|just landed)\b/gi, ' ')
    .replace(/\b(promo|special|offer|sale|now|available|only|just|new|deal|discount)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(we come|takes?|per night|tonight|visit|walk|book|with breakfast|hot and|fast delivery|delivery|\d+\s*(?:mins?|hours?|hrs?))\b.*$/i, '')
    .replace(/[\s,;:+\-/&]+$/, '')
    .trim();
  if (!title) title = type === 'PRODUCT' ? 'New item' : 'New service';
  title = title.length > 60 ? title.slice(0, 57).trim() + '…' : title;

  return { type, title, price, durationMinutes, mode, homeFee: mode === 'IN_SHOP' || mode === 'STAY' ? 0 : homeFee, categoryId };
}

export const SAMPLE_CAPTIONS = {
  service: 'Knotless Braids Promo ₦18,500! Takes 3 hours. Visit our studio or book Home Service (+₦3,000 travel). DM or tap to book.',
  product: 'Fresh arrival 🔥 iPhone 15 Pro Max clear case ₦6,500. Fast delivery anywhere in town. Order now!',
};
