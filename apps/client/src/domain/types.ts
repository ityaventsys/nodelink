// Domain types for the unified NodeLink client (BSD v1.2).
// NOTE: reconcile OrderStatus / OrderType with packages/shared when wiring Supabase.

export type OrderType = 'STORE_ORDER' | 'DIRECT_DELIVERY' | 'PLACE_PICKUP';

export type OrderStatus =
  | 'PENDING_MERCHANT_CONFIRMATION'
  | 'RIDER_DISPATCHED'
  | 'DELIVERED';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export type CategoryGroup = 'business' | 'landmark';

/**
 * What a NodeLink merchant in a category sells. This decides the pin colour, the card button and the flow:
 *  PRODUCT  add to cart, hub rider delivery (emerald pin)
 *  SERVICE  book a slot, in-shop and/or home-call (indigo pin, no cart)
 *  STAY     reserve a room or table (indigo pin, no cart)
 *  LANDMARK directions or rider pickup (slate pin)
 */
export type OfferingKind = 'PRODUCT' | 'SERVICE' | 'STAY' | 'LANDMARK';
/** How a service can be delivered. STAY is for rooms and tables. */
export type ServiceMode = 'IN_SHOP' | 'HOME_CALL' | 'BOTH' | 'STAY';
/** What the customer picked when booking. */
export type FulfillmentMode = 'IN_SHOP' | 'HOME_CALL' | 'STAY';
export type PaymentOption = 'FULL' | 'DEPOSIT' | 'VENUE';
export type BookingStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface Category {
  id: string;
  label: string;
  group: CategoryGroup;
  icon: string; // Ionicons name
  color: string;
  /** Extra words people search with (synonyms, plurals, local terms). */
  keywords: string[];
  /** NodeLink-onboarded merchants in this category sell items, services or stays. */
  catalog: boolean;
  /** The kind of offering onboarded merchants here have (LANDMARK = listing only). */
  offering: OfferingKind;
}

/** Anything that gets a pin: a NodeLink merchant, a Google-style business listing, an artisan or a landmark. */
export interface Place {
  id: string;
  name: string;
  categoryId: string;
  coordinate: LatLng;
  address: string;
  /** 'nodelink' = onboarded merchant with a catalog; 'google' = listing only (Tier 2). */
  source: 'nodelink' | 'google';
  rating: number;
  reviewCount: number;
  /** Opening hours as minutes after midnight. 0 to 1440 = open 24 hours. A close time above 1440 runs past midnight. */
  opensAt: number;
  closesAt: number;
  phone: string;
  /** Searchable words: services, specialities, popular items. */
  tags: string[];
  /** Primary offering kind (from its category). Only onboarded NodeLink places act on it. */
  kind: OfferingKind;
  /** One line about the place, e.g. "24/7 Emergency & Out-Patient Clinic". */
  blurb: string;
  /** Minutes since the merchant was last active (trust signal in ranking). 0 for listings. */
  lastActiveMins: number;
  /** Distance from the position the query was made for. */
  distanceKm: number;
}

/** A catalog item sold by a NodeLink merchant. */
export interface Product {
  id: string;
  placeId: string;
  merchantId: string; // same as placeId; carts and orders use this name
  merchantName: string;
  merchantArea: string;
  categoryId: string;
  title: string;
  price: number;
  deliveryFee: number;
  distanceKm: number;
  /** Shop-to-buyer route distance used for the delivery fee. */
  routeKm: number;
  etaMins: number;
  stock: string;
  stockLevel: 'IN_STOCK' | 'LOW_STOCK';
  description: string;
  specs: string[];
  /** Digits with country code (e.g. 2348012345678). Empty = no contact number on file. */
  sellerPhone: string;
  lastActive: string;
  coordinate: LatLng;
  icon: string; // Ionicons name
  accent: string; // tile colour
}

/** A bookable service or stay sold by a NodeLink merchant (no cart: it is booked into a time slot). */
export interface ServiceOffering {
  id: string;
  placeId: string;
  merchantId: string;
  merchantName: string;
  merchantArea: string;
  categoryId: string;
  kind: 'SERVICE' | 'STAY';
  title: string;
  /** Per appointment, or per night / table for stays. */
  price: number;
  durationMinutes: number | null;
  mode: ServiceMode;
  /** Base specialist travel fee for home calls (0 for in-shop only). */
  homeServiceBaseFee: number;
  /** Travel fee for this customer's distance (0 when the merchant does not come to you). */
  homeTravelFee: number;
  /** Deposit percentage the merchant accepts to lock a slot. */
  depositPct: number;
  description: string;
  specs: string[];
  sellerPhone: string;
  coordinate: LatLng;
  distanceKm: number;
  icon: string;
  accent: string;
}

export interface TimeSlot {
  label: string;
  available: boolean;
}

export interface Booking {
  code: string; // NL-BK-4829
  offeringId: string;
  placeId: string;
  merchantName: string;
  serviceTitle: string;
  kind: 'SERVICE' | 'STAY';
  mode: FulfillmentMode;
  dateISO: string;
  dateLabel: string;
  timeSlot: string;
  nights: number;
  servicePrice: number;
  travelFee: number;
  total: number;
  paidNow: number;
  payment: PaymentOption;
  paymentLabel: string;
  serviceAddress: string;
  note: string;
  status: BookingStatus;
}

export interface BookingDraft {
  offering: ServiceOffering;
  mode: FulfillmentMode;
  nights: number;
  dateISO: string;
  dateLabel: string;
  timeSlot: string;
  payment: PaymentOption;
  serviceAddress: string;
  note: string;
}

/** What the merchant's AI extractor produced from a pasted caption, after publishing it to the map. */
export interface PublishedListing {
  type: 'SERVICE' | 'STAY' | 'PRODUCT';
  placeId: string;
  merchantName: string;
  categoryId: string;
  title: string;
  price: number;
  durationMinutes: number | null;
  mode: ServiceMode;
  homeFee: number;
}

export interface RiderAssignment {
  name: string;
  plate: string;
  etaLabel: string;
  progress: number; // 0-100
}

export interface Order {
  id: string;
  type: OrderType;
  status: OrderStatus;
  title: string;
  subtitle: string;
  amount: number;
  timeLabel: string;
  merchantId?: string;
  buyerName?: string;
  dropoff?: string;
  deliveryNote?: string;
  rider?: RiderAssignment;
}

export interface UserProfile {
  id: string;
  fullName: string;
  initials: string;
  area: string;
  walletBalance: number;
  defaultAddress: string;
  shortAddress: string;
  isMerchantTier: boolean;
}

export interface MerchantDashboard {
  merchantId: string;
  merchantName: string;
  area: string;
  tier1Indexed: boolean;
  aiViews: number;
  aiMatches: number;
  cartAdds: number;
  aiGmv: number;
  orders: Order[];
}

export interface CartLine {
  product: Product;
  qty: number;
}

export interface Cart {
  merchantId: string;
  merchantName: string;
  pickupAddress: string;
  deliveryFee: number;
  etaMins: number;
  routeKm: number;
  lines: CartLine[];
}

export interface Hub {
  id: string;
  label: string;
  coordinate: LatLng;
  distanceKm: number;
}

export interface NearbyData {
  center: LatLng;
  radiusKm: number;
  places: Place[]; // nearest first
  products: Product[];
  /** Bookable services and stays (Tier 1B). */
  services: ServiceOffering[];
  hubs: Hub[];
}

export interface AiSearchResult {
  query: string;
  radiusKm: number;
  tier1: Product[];
  /** Bookable services and stays that matched (Tier 1B). */
  services: ServiceOffering[];
  tier2: Place[];
}

export interface ParcelTier {
  label: string;
  fare: number;
}
