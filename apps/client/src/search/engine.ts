import type { Place, Product, ServiceOffering } from '../domain/types';
import { openStatus } from '../domain/hours';
import { getCategory } from '../mock/categories';

/**
 * Search over places and products. Pure functions, no network: the Explore screen runs it on every
 * keystroke against the data around you, so results update instantly. A backend search can later
 * implement the same signature.
 *
 * What it understands:
 *  - names, category names and synonyms ("barbing" finds barber shops, "vulcaniser" finds vulcanizers)
 *  - tags and product titles ("power bank", "jollof", "puncture")
 *  - typos ("saloon", "restuarant"), plurals and prefixes ("pharm")
 *  - numbers with commas ("20,000mAh" matches "20000mah")
 *  - phrases: "under ₦25k", "open now", "within 2km", "... near me" / "... in <area>"
 *
 * Ranking follows the backend spec (NodeLink Hybrid Discovery Engine), so mock behaviour matches production:
 *   Tier 1 item  = A × (0.45·R + 0.25·D + 0.15·T + 0.15·P)
 *     R relevance (lexical here; the backend blends in vector similarity), D = exp(−distanceKm / 5),
 *     T = 0.40·verified + 0.30·rating/5 + 0.30·exp(−minutesSinceActive / 72h), P = budget fit,
 *     A = stock factor (1.0 in stock, 0.75 low stock).
 *   Tier 2 place = 0.40·R + 0.30·D + 0.20·rating/5 + 0.10·openNow
 */

export interface ParsedQuery {
  tokens: string[];
  maxPrice: number | null;
  openNow: boolean;
  withinKm: number | null;
}

export interface PlaceHit {
  place: Place;
  score: number;
  /** Items from this merchant that matched (or its first items when the name/category matched). */
  products: Product[];
  /** Bookable services and stays from this merchant that matched. */
  services: ServiceOffering[];
}

export interface ProductHit {
  product: Product;
  score: number;
}

export interface ServiceHit {
  service: ServiceOffering;
  score: number;
}

export interface SearchOutput {
  parsed: ParsedQuery;
  places: PlaceHit[];
  products: ProductHit[];
  services: ServiceHit[];
  /** True when nothing matched every word, so results match most of the words instead. */
  relaxed: boolean;
}

export interface SearchIndex {
  places: Place[];
  products: Product[];
  services?: ServiceOffering[];
}

const STOP = new Set([
  'near', 'nearby', 'me', 'my', 'in', 'at', 'around', 'the', 'a', 'an', 'for', 'to', 'of', 'and', 'with',
  'shop', 'shops', 'store', 'stores', 'best', 'good', 'buy', 'find', 'where', 'can', 'i', 'get', 'some', 'any', 'place', 'places', 'is',
  'book', 'booking', 'appointment', 'appointments', 'reserve', 'reservation', 'slot', 'slots', 'home', 'service', 'services',
]);

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const words = (s: string) => norm(s).split(' ').filter(Boolean);
const stem = (w: string) => (w.length > 4 && w.endsWith('es') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

export function parseQuery(raw: string): ParsedQuery {
  let text = raw.trim();
  let maxPrice: number | null = null;
  let openNow = false;
  let withinKm: number | null = null;

  const within = text.match(/within\s*(\d+(?:\.\d+)?)\s*km/i);
  if (within) {
    withinKm = parseFloat(within[1]);
    text = text.replace(within[0], ' ');
  }

  const price = text.match(/(?:under|below|less than|cheaper than|max(?:imum)?)\s*₦?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m)?\b/i);
  if (price) {
    let n = parseFloat(price[1].replace(/,/g, ''));
    if (!Number.isNaN(n)) {
      if (price[2]?.toLowerCase() === 'k') n *= 1000;
      if (price[2]?.toLowerCase() === 'm') n *= 1_000_000;
      maxPrice = n;
    }
    text = text.replace(price[0], ' ');
  }

  if (/\bopen(?:\s+now)?\b/i.test(text)) {
    openNow = true;
    text = text.replace(/\bopen(?:\s+now)?\b/gi, ' ');
  }

  // "solar repair near Wuse 2" / "pharmacy in Lekki": the place after near/in/around is ignored,
  // because results are already ranked around your GPS position.
  const loc = text.match(/^(.*?)\b(?:near|nearby|around|in|at)\b/i);
  if (loc && loc[1].trim()) text = loc[1];

  const tokens = words(text).filter((t) => !STOP.has(t));
  return { tokens, maxPrice, openNow, withinKm };
}

// ---------------------------------------------------------------- matching

/** Edit distance, giving up (returns limit + 1) once it must exceed `limit`. */
function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** 0 to 1: how well query word `q` matches document word `w`. */
function wordScore(q: string, w: string): number {
  if (q === w) return 1;
  if (stem(q) === stem(w)) return 0.95;
  // A 2-3 letter prefix is weak evidence ("bar" is also the start of "barbershop"), so it counts for less.
  if (q.length >= 2 && w.startsWith(q)) return q.length >= 4 ? 0.85 : 0.4;
  if (q.length >= 3 && w.includes(q)) return 0.55;
  if (q.length >= 4 && w.length >= 4) {
    const limit = q.length >= 8 ? 2 : 1;
    const d = editDistance(q, w, limit);
    if (d <= limit) return d === 1 ? 0.62 : 0.5;
  }
  return 0;
}

function bestIn(q: string, field: string[]): number {
  let best = 0;
  for (const w of field) {
    const s = wordScore(q, w);
    if (s > best) {
      best = s;
      if (s === 1) break;
    }
  }
  return best;
}

interface PlaceDoc {
  name: string[];
  category: string[];
  tags: string[];
  items: string[];
  address: string[];
}

const docCache = new Map<string, PlaceDoc>();

function placeDoc(p: Place, products: Product[], services: ServiceOffering[]): PlaceDoc {
  const cached = docCache.get(p.id);
  if (cached) return cached;
  const cat = getCategory(p.categoryId);
  const doc: PlaceDoc = {
    name: words(p.name),
    category: [...words(cat.label), ...cat.keywords.flatMap(words)],
    tags: p.tags.flatMap(words),
    items: [...products.flatMap((x) => words(x.title)), ...services.flatMap((x) => words(x.title))],
    address: words(p.address),
  };
  docCache.set(p.id, doc);
  return doc;
}

const W = { name: 3, category: 2, tags: 1.6, items: 1.4, address: 0.4 };

interface ProductDoc {
  title: string[];
  category: string[];
  merchant: string[];
  detail: string[];
}

const productDocCache = new Map<string, ProductDoc>();
const serviceDocCache = new Map<string, ProductDoc>();

function productDoc(pr: Product): ProductDoc {
  const cached = productDocCache.get(pr.id);
  if (cached) return cached;
  const cat = getCategory(pr.categoryId);
  const doc: ProductDoc = {
    title: words(pr.title),
    category: [...words(cat.label), ...cat.keywords.flatMap(words)],
    merchant: words(pr.merchantName),
    detail: [...words(pr.description), ...pr.specs.flatMap(words)],
  };
  productDocCache.set(pr.id, doc);
  return doc;
}

function serviceDoc(sv: ServiceOffering): ProductDoc {
  const cached = serviceDocCache.get(sv.id);
  if (cached) return cached;
  const cat = getCategory(sv.categoryId);
  const doc: ProductDoc = {
    title: words(sv.title),
    category: [...words(cat.label), ...cat.keywords.flatMap(words)],
    merchant: words(sv.merchantName),
    detail: [...words(sv.description), ...sv.specs.flatMap(words)],
  };
  serviceDocCache.set(sv.id, doc);
  return doc;
}

// ---------------------------------------------------------------- scoring (per the backend spec)

const MAX_FIELD = 3; // heaviest field weight, so relevance lands in 0..1
export const STRONG_TIER1 = 0.45; // spec: fewer than 3 items scoring at least this triggers the Tier 2 fallback

const geoDecay = (km: number) => Math.exp(-km / 5);
const trust = (verified: boolean, rating: number, activeMins: number) =>
  0.4 * (verified ? 1 : 0) + 0.3 * (rating / 5) + 0.3 * Math.exp(-activeMins / (72 * 60));

// ---------------------------------------------------------------- public search

export function searchNearby(index: SearchIndex, raw: string, now: Date, limit = 12): SearchOutput {
  const parsed = parseQuery(raw);
  const { tokens, maxPrice, openNow, withinKm } = parsed;

  const placeById = new Map(index.places.map((pl) => [pl.id, pl]));
  const productsByPlace = new Map<string, Product[]>();
  for (const pr of index.products) {
    const list = productsByPlace.get(pr.placeId);
    if (list) list.push(pr);
    else productsByPlace.set(pr.placeId, [pr]);
  }

  const servicesByPlace = new Map<string, ServiceOffering[]>();
  for (const sv of index.services ?? []) {
    const list = servicesByPlace.get(sv.placeId);
    if (list) list.push(sv);
    else servicesByPlace.set(sv.placeId, [sv]);
  }

  const noFilters = maxPrice == null && !openNow && withinKm == null;
  if (tokens.length === 0 && noFilters) return { parsed, places: [], products: [], services: [], relaxed: false };

  const run = (minShare: number) => {
    const placeHits: PlaceHit[] = [];
    const productHits: ProductHit[] = [];

    // ---- Tier 1: items
    for (const pr of index.products) {
      if (maxPrice != null && pr.price > maxPrice) continue;
      if (withinKm != null && pr.distanceKm > withinKm) continue;
      const owner = placeById.get(pr.placeId);
      if (openNow && owner && !openStatus(owner, now).open) continue;

      let total = 0;
      let matched = 0;
      if (tokens.length === 0) {
        total = MAX_FIELD * 0.5;
        matched = 1;
      } else {
        const fields = productDoc(pr);
        for (const t of tokens) {
          const s = Math.max(bestIn(t, fields.title) * 3, bestIn(t, fields.category) * 1.5, bestIn(t, fields.merchant) * 1.2, bestIn(t, fields.detail) * 0.7);
          if (s > 0) {
            matched++;
            total += s;
          }
        }
      }
      if (matched < Math.max(1, Math.ceil(tokens.length * minShare))) continue;

      const R = total / (Math.max(1, tokens.length) * MAX_FIELD);
      const D = geoDecay(pr.distanceKm);
      const T = owner ? trust(owner.source === 'nodelink', owner.rating, owner.lastActiveMins) : 0.5;
      const P = maxPrice != null ? Math.max(0, 1 - pr.price / maxPrice) : 0.5;
      const A = pr.stockLevel === 'LOW_STOCK' ? 0.75 : 1;
      productHits.push({ product: pr, score: A * (0.45 * R + 0.25 * D + 0.15 * T + 0.15 * P) });
    }
    productHits.sort((a, b) => b.score - a.score || a.product.distanceKm - b.product.distanceKm);

    // ---- Tier 1B: bookable services and stays (always in stock, so A = 1)
    const serviceHits: ServiceHit[] = [];
    for (const sv of index.services ?? []) {
      if (maxPrice != null && sv.price > maxPrice) continue;
      if (withinKm != null && sv.distanceKm > withinKm) continue;
      const owner = placeById.get(sv.placeId);
      if (openNow && owner && !openStatus(owner, now).open) continue;

      let total = 0;
      let matched = 0;
      if (tokens.length === 0) {
        total = MAX_FIELD * 0.5;
        matched = 1;
      } else {
        const fields = serviceDoc(sv);
        for (const t of tokens) {
          const s = Math.max(bestIn(t, fields.title) * 3, bestIn(t, fields.category) * 1.5, bestIn(t, fields.merchant) * 1.2, bestIn(t, fields.detail) * 0.7);
          if (s > 0) {
            matched++;
            total += s;
          }
        }
      }
      if (matched < Math.max(1, Math.ceil(tokens.length * minShare))) continue;

      const R = total / (Math.max(1, tokens.length) * MAX_FIELD);
      const D = geoDecay(sv.distanceKm);
      const T = owner ? trust(owner.source === 'nodelink', owner.rating, owner.lastActiveMins) : 0.5;
      const P = maxPrice != null ? Math.max(0, 1 - sv.price / maxPrice) : 0.5;
      serviceHits.push({ service: sv, score: 0.45 * R + 0.25 * D + 0.15 * T + 0.15 * P });
    }
    serviceHits.sort((a, b) => b.score - a.score || a.service.distanceKm - b.service.distanceKm);
    const serviceScore = new Map(serviceHits.map((h) => [h.service.id, h.score]));

    // ---- places (Tier 1 merchants and Tier 2 listings / landmarks)
    const productScore = new Map(productHits.map((h) => [h.product.id, h.score]));
    for (const pl of index.places) {
      if (withinKm != null && pl.distanceKm > withinKm) continue;
      const status = openStatus(pl, now);
      if (openNow && !status.open) continue;
      const items = productsByPlace.get(pl.id) ?? [];
      const offers = servicesByPlace.get(pl.id) ?? [];
      // A price cap rules out merchants whose every item and service is over budget; plain listings have no prices and stay.
      if (maxPrice != null && items.length + offers.length > 0 && !items.some((x) => x.price <= maxPrice) && !offers.some((x) => x.price <= maxPrice)) continue;

      let total = 0;
      let matched = 0;
      if (tokens.length === 0) {
        total = MAX_FIELD * 0.5;
        matched = 1;
      } else {
        const doc = placeDoc(pl, items, offers);
        for (const t of tokens) {
          const s = Math.max(
            bestIn(t, doc.name) * W.name,
            bestIn(t, doc.category) * W.category,
            bestIn(t, doc.tags) * W.tags,
            bestIn(t, doc.items) * W.items,
            bestIn(t, doc.address) * W.address,
          );
          if (s > 0) {
            matched++;
            total += s;
          }
        }
      }
      if (matched < Math.max(1, Math.ceil(tokens.length * minShare))) continue;

      const R = total / (Math.max(1, tokens.length) * MAX_FIELD);
      let score = 0.4 * R + 0.3 * geoDecay(pl.distanceKm) + 0.2 * (pl.rating / 5) + 0.1 * (status.open ? 1 : 0);
      if (pl.source === 'nodelink') score *= 1.08; // verified storefronts edge out equal listings

      const matchedItems = items
        .filter((x) => (maxPrice == null || x.price <= maxPrice) && (productScore.get(x.id) ?? 0) > 0)
        .sort((a, b) => (productScore.get(b.id) ?? 0) - (productScore.get(a.id) ?? 0));
      const shown = matchedItems.length > 0 ? matchedItems : items.filter((x) => maxPrice == null || x.price <= maxPrice);
      const matchedOffers = offers
        .filter((x) => (maxPrice == null || x.price <= maxPrice) && (serviceScore.get(x.id) ?? 0) > 0)
        .sort((a, b) => (serviceScore.get(b.id) ?? 0) - (serviceScore.get(a.id) ?? 0));
      const shownOffers = matchedOffers.length > 0 ? matchedOffers : offers.filter((x) => maxPrice == null || x.price <= maxPrice);
      placeHits.push({ place: pl, score, products: shown.slice(0, 5), services: shownOffers.slice(0, 5) });
    }
    placeHits.sort((a, b) => b.score - a.score || a.place.distanceKm - b.place.distanceKm);

    return { places: placeHits.slice(0, limit), products: productHits.slice(0, limit), services: serviceHits.slice(0, limit) };
  };

  // Strict pass: every word must match. If that finds nothing, match most of the words instead.
  const strict = run(1);
  if (strict.places.length > 0 || strict.products.length > 0 || tokens.length < 2) return { parsed, ...strict, relaxed: false };
  const relaxed = run(0.5);
  return { parsed, ...relaxed, relaxed: true };
}
