import type {
  AiSearchResult,
  Booking,
  BookingDraft,
  Cart,
  LatLng,
  MerchantDashboard,
  NearbyData,
  Order,
  ParcelTier,
  Place,
  PublishedListing,
  ServiceOffering,
  TimeSlot,
  UserProfile,
} from '../domain/types';
import { PLACE_PICKUP_FEE } from '../domain/pricing';
import { MY_MERCHANT_ID, mockMerchantBase, mockOrders, mockProfile, mockRiders } from '../mock/data';
import { daySlots, PAYMENT_LABEL, quoteBooking, slotKey, supportsHome } from '../domain/booking';
import { haversineKm } from '../lib/geo';
import { parseCaption } from '../mock/captionParser';
import { getCategory } from '../mock/categories';
import { decorateProduct, decorateService, generateNearby, type BasePlace, type BaseProduct, type BaseService } from '../mock/generator';
import { searchNearby, STRONG_TIER1 } from '../search/engine';
import { getLocationState } from '../state/locationStore';
import type { NodeLinkApi } from './api';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const latency = () => sleep(250 + Math.random() * 250);

// In-memory "database" so orders/wallet persist across screens during a session.
const db = {
  profile: { ...mockProfile } as UserProfile,
  orders: mockOrders.map((o) => ({ ...o })) as Order[],
  bookings: [] as Booking[],
  /** Listings the merchant published from a caption. They show up on the map like any other place. */
  published: { places: [] as BasePlace[], products: [] as BaseProduct[], services: [] as BaseService[] },
  riderCursor: 0,
};

const newOrderId = () => 'NL-' + Math.floor(9100 + Math.random() * 900);

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Slots already held by this customer's own bookings (cancelled and no-show ones free the slot). */
function takenKeys(): Set<string> {
  const keys = new Set<string>();
  for (const b of db.bookings) {
    if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') continue;
    keys.add(slotKey(b.offeringId, b.dateISO, b.timeSlot));
  }
  return keys;
}

function newBookingCode(): string {
  let code = '';
  do code = 'NL-BK-' + Math.floor(1000 + Math.random() * 9000);
  while (db.bookings.some((b) => b.code === code));
  return code;
}

/** Generated places plus anything the merchant has published from a caption. */
function nearby(center: LatLng, radiusKm: number): NearbyData {
  const data = generateNearby(center, radiusKm);
  if (db.published.places.length === 0) return data;
  const places = [...data.places];
  const products = [...data.products];
  const services = [...data.services];
  const dist = new Map<string, number>();
  for (const bp of db.published.places) {
    const d = haversineKm(center, bp.coordinate);
    if (d > radiusKm) continue;
    dist.set(bp.id, d);
    places.push({ ...bp, distanceKm: round2(d) });
  }
  for (const pr of db.published.products) {
    const d = dist.get(pr.placeId);
    if (d != null) products.push(decorateProduct(pr, d));
  }
  for (const sv of db.published.services) {
    const d = dist.get(sv.placeId);
    if (d != null) services.push(decorateService(sv, d));
  }
  places.sort((a, b) => a.distanceKm - b.distanceKm);
  products.sort((a, b) => a.distanceKm - b.distanceKm);
  services.sort((a, b) => a.distanceKm - b.distanceKm);
  return { ...data, places, products, services };
}

// Stand-in business names for listings published from a caption.
const PUBLISH_NAMES: Record<string, string> = {
  beauty_studios: 'Velvet Crown Beauty Studio',
  barber_shop: 'Sharp Cutz Barbers',
  design_print: 'PixelPress Studio',
  vulcanizers: 'RoadReady Mobile Tyres',
  hotels: 'Harbour Lodge Suites',
  bar_lounges: 'Skyline Rooftop Lounge',
  phones_accessories: 'SwiftTech Store',
  restaurants: "Mama's Kitchen Express",
  boutique: 'Ayo Styles Boutique',
  provision_stores: 'QuickMart Provisions',
  groceries_stores: 'Fresh Basket Groceries',
  foodstuff_vendors: 'Mama Put Foodstuff',
  electronics: 'SwiftTech Electronics',
};

function nextRider() {
  const r = mockRiders[db.riderCursor % mockRiders.length];
  db.riderCursor += 1;
  return r;
}

export const mockApi: NodeLinkApi = {
  async getProfile() {
    await latency();
    return { ...db.profile };
  },

  async getNearby({ center, radiusKm }: { center: LatLng; radiusKm: number }): Promise<NearbyData> {
    await sleep(120 + Math.random() * 180);
    return nearby(center, radiusKm);
  },

  async searchHybrid(query: string, radiusKm: number, center: LatLng, categoryIds?: string[]): Promise<AiSearchResult> {
    await sleep(900); // long enough to show the streaming status text
    const data = nearby(center, radiusKm);
    const allow = categoryIds && categoryIds.length > 0 ? new Set(categoryIds) : null;
    const places = allow ? data.places.filter((p) => allow.has(p.categoryId)) : data.places;
    const products = allow ? data.products.filter((p) => allow.has(p.categoryId)) : data.products;
    const services = allow ? data.services.filter((p) => allow.has(p.categoryId)) : data.services;
    const out = searchNearby({ places, products, services }, query, new Date(), 12);

    const tier1 = out.products.slice(0, 8).map((h) => h.product);
    // Spec rule: with fewer than 3 strong Tier 1 matches, lean on Tier 2 (Google Places) listings and landmarks.
    const strong = out.products.filter((h) => h.score >= STRONG_TIER1).length;
    const listings = out.places.filter((h) => h.place.source === 'google').map((h) => h.place);
    const tier2 = listings.slice(0, strong < 3 ? 4 : 2);
    const bookable = out.services.slice(0, 6).map((h) => h.service);
    return { query, radiusKm, tier1, services: bookable, tier2 };
  },

  async getAvailability(offering: ServiceOffering, dateISO: string): Promise<TimeSlot[]> {
    await sleep(150 + Math.random() * 150);
    return daySlots(offering, dateISO, new Date(), takenKeys());
  },

  async createBooking(draft: BookingDraft): Promise<Booking> {
    await latency();
    const o = draft.offering;
    const slot = daySlots(o, draft.dateISO, new Date(), takenKeys()).find((s) => s.label === draft.timeSlot);
    if (!slot || !slot.available) throw new Error('That slot was just taken. Please pick another time.');
    if (draft.mode === 'HOME_CALL' && !supportsHome(o)) throw new Error('This provider does not offer home service.');

    const q = quoteBooking(o, draft.mode, draft.nights, draft.payment);
    if (db.profile.walletBalance < q.dueNow) throw new Error('Insufficient wallet balance');
    db.profile.walletBalance -= q.dueNow;

    const booking: Booking = {
      code: newBookingCode(),
      offeringId: o.id,
      placeId: o.placeId,
      merchantName: o.merchantName,
      serviceTitle: o.title,
      kind: o.kind,
      mode: draft.mode,
      dateISO: draft.dateISO,
      dateLabel: draft.dateLabel,
      timeSlot: draft.timeSlot,
      nights: draft.nights,
      servicePrice: q.servicePrice,
      travelFee: q.travelFee,
      total: q.total,
      paidNow: q.dueNow,
      payment: draft.payment,
      paymentLabel: PAYMENT_LABEL[draft.payment],
      serviceAddress: draft.mode === 'HOME_CALL' ? draft.serviceAddress : o.merchantArea,
      note: draft.note.trim(),
      status: 'CONFIRMED',
    };
    db.bookings.unshift(booking);
    return { ...booking };
  },

  async listBookings() {
    await latency();
    return db.bookings.map((b) => ({ ...b }));
  },

  async publishFromCaption(caption: string, near: LatLng): Promise<PublishedListing> {
    await sleep(900); // the "AI" is thinking
    const parsed = parseCaption(caption);
    if (parsed.price == null) throw new Error("Couldn't find a price in that caption. Include an amount like ₦5,000.");

    const cat = getCategory(parsed.categoryId);
    const stamp = Date.now();
    const placeId = `pub_${stamp}`;
    const merchantName = PUBLISH_NAMES[parsed.categoryId] ?? 'My NodeLink Store';
    // Published a short walk from the merchant, so the new pin is visible right away.
    const coordinate: LatLng = { latitude: near.latitude + 0.0012, longitude: near.longitude + 0.001 };
    const place: BasePlace = {
      id: placeId, name: merchantName, categoryId: parsed.categoryId, coordinate, address: 'New listing', source: 'nodelink',
      rating: 4.6, reviewCount: 1, opensAt: 9 * 60, closesAt: 20 * 60, phone: '', tags: [parsed.title.toLowerCase()],
      kind: parsed.type === 'PRODUCT' ? 'PRODUCT' : parsed.type, blurb: parsed.title, lastActiveMins: 0,
    };
    db.published.places.push(place);

    if (parsed.type === 'PRODUCT') {
      db.published.products.push({
        id: `${placeId}_0`, placeId, merchantId: placeId, merchantName, merchantArea: place.address, categoryId: parsed.categoryId,
        title: parsed.title, price: parsed.price, stock: 'In Stock', stockLevel: 'IN_STOCK',
        description: caption.trim().slice(0, 220), specs: ['Published from a social post', 'Delivered by a NodeLink hub rider'],
        sellerPhone: '', lastActive: 'Active now', coordinate, icon: cat.icon, accent: cat.color,
      });
    } else {
      db.published.services.push({
        id: `${placeId}_s0`, placeId, merchantId: placeId, merchantName, merchantArea: place.address, categoryId: parsed.categoryId,
        kind: parsed.type, title: parsed.title, price: parsed.price, durationMinutes: parsed.durationMinutes, mode: parsed.mode,
        homeServiceBaseFee: parsed.homeFee, depositPct: 30, description: caption.trim().slice(0, 220),
        specs: [parsed.durationMinutes ? `Duration: ${parsed.durationMinutes} mins` : 'Per night / per table', 'Published from a social post'],
        sellerPhone: '', coordinate, icon: cat.icon, accent: cat.color,
      });
    }
    return {
      type: parsed.type, placeId, merchantName, categoryId: parsed.categoryId, title: parsed.title, price: parsed.price,
      durationMinutes: parsed.durationMinutes, mode: parsed.mode, homeFee: parsed.homeFee,
    };
  },

  async listOrders() {
    await latency();
    return db.orders.map((o) => ({ ...o }));
  },

  async placeStoreOrder(cart: Cart, deliveryNote: string) {
    await latency();
    const subtotal = cart.lines.reduce((s, l) => s + l.product.price * l.qty, 0);
    const total = subtotal + cart.deliveryFee;
    if (db.profile.walletBalance < total) {
      throw new Error('Insufficient wallet balance');
    }
    db.profile.walletBalance -= total;
    const count = cart.lines.reduce((s, l) => s + l.qty, 0);
    const order: Order = {
      id: newOrderId(),
      type: 'STORE_ORDER',
      status: 'PENDING_MERCHANT_CONFIRMATION',
      title: `${cart.merchantName} (${count} item${count === 1 ? '' : 's'})`,
      subtitle: cart.lines.map((l) => `${l.qty}x ${l.product.title}`).join(', '),
      amount: total,
      timeLabel: 'Just now',
      merchantId: cart.merchantId,
      buyerName: db.profile.fullName,
      dropoff: db.profile.defaultAddress,
      deliveryNote: deliveryNote.trim() || undefined,
    };
    db.orders.unshift(order);
    return { ...order };
  },

  async createParcelOrder(pickup: string, dropoff: string, tier: ParcelTier) {
    await latency();
    const r = nextRider();
    const order: Order = {
      id: newOrderId(),
      type: 'DIRECT_DELIVERY',
      status: 'RIDER_DISPATCHED',
      title: `Parcel: ${pickup.split(',')[0]} → ${dropoff.split(',')[0]}`,
      subtitle: `${tier.label} • Instant Dispatch`,
      amount: tier.fare,
      timeLabel: 'Just now',
      rider: { name: r.name, plate: r.plate, etaLabel: '4 mins to pickup', progress: 20 },
    };
    db.orders.unshift(order);
    return { ...order };
  },

  async requestPlacePickup(place: Place, instruction: string) {
    await latency();
    if (db.profile.walletBalance < PLACE_PICKUP_FEE) {
      throw new Error('Insufficient wallet balance');
    }
    db.profile.walletBalance -= PLACE_PICKUP_FEE;
    const r = nextRider();
    const order: Order = {
      id: newOrderId(),
      type: 'PLACE_PICKUP',
      status: 'RIDER_DISPATCHED',
      title: `Pickup: ${place.name}`,
      subtitle: instruction.trim() || 'Rider collects on your behalf',
      amount: PLACE_PICKUP_FEE,
      timeLabel: 'Just now',
      rider: { name: r.name, plate: r.plate, etaLabel: '6 mins to pickup', progress: 15 },
    };
    db.orders.unshift(order);
    return { ...order };
  },

  async getMerchantDashboard(): Promise<MerchantDashboard> {
    await latency();
    const orders = db.orders
      .filter((o) => o.type === 'STORE_ORDER' && o.merchantId === MY_MERCHANT_ID)
      .map((o) => ({ ...o }));
    return { ...mockMerchantBase, area: getLocationState().areaName ?? 'your area', orders };
  },

  async acceptAndDispatch(orderId: string) {
    await latency();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) throw new Error('Order not found');
    const r = nextRider();
    order.status = 'RIDER_DISPATCHED';
    order.rider = { name: r.name, plate: r.plate, etaLabel: '3 mins to shop pickup', progress: 25 };
    return { ...order };
  },
};
