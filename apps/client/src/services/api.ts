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

/**
 * The only thing screens talk to. Today it is backed by mockApi.ts;
 * later a supabaseApi.ts implements the same interface (RPCs + RLS)
 * and the UI does not change.
 */
export interface NodeLinkApi {
  getProfile(): Promise<UserProfile>;
  /** Everything around a position (all categories, nearest first). A backend does this with a PostGIS radius query. */
  getNearby(params: { center: LatLng; radiusKm: number }): Promise<NearbyData>;
  /**
   * Hybrid search around `center`: Tier 1 (NodeLink catalog items) plus the Tier 2 Google Places fallback
   * (used more when fewer than 3 items score well). `categoryIds` limits it to the user's interests.
   */
  searchHybrid(query: string, radiusKm: number, center: LatLng, categoryIds?: string[]): Promise<AiSearchResult>;
  /** Open slots for one day (Step 2 of the booking flow). Mirrors the AI tool `check_service_availability`. */
  getAvailability(offering: ServiceOffering, dateISO: string): Promise<TimeSlot[]>;
  /** Saves a reservation and a QR pass (Step 3). Mirrors the AI tool `prepare_service_booking` + confirmation. */
  createBooking(draft: BookingDraft): Promise<Booking>;
  /** The customer's bookings and stays, newest first (also the merchant's incoming queue while testing). */
  listBookings(): Promise<Booking[]>;
  /** Merchant AI extractor: reads an Instagram/TikTok caption, classifies it and publishes a live pin near `near`. */
  publishFromCaption(caption: string, near: LatLng): Promise<PublishedListing>;
  listOrders(): Promise<Order[]>;
  /** STORE_ORDER: created PENDING_MERCHANT_CONFIRMATION. */
  placeStoreOrder(cart: Cart, deliveryNote: string): Promise<Order>;
  /** DIRECT_DELIVERY: point-to-point parcel. */
  createParcelOrder(pickup: string, dropoff: string, tier: ParcelTier): Promise<Order>;
  /** PLACE_PICKUP: rider collects from an un-onboarded Google place. */
  requestPlacePickup(place: Place, instruction: string): Promise<Order>;
  getMerchantDashboard(): Promise<MerchantDashboard>;
  /** Merchant accepts and requests a hub rider (1-tap dispatch). */
  acceptAndDispatch(orderId: string): Promise<Order>;
}
