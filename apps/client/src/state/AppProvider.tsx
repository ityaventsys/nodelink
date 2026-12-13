import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Booking, BookingDraft, Cart, LatLng, Order, ParcelTier, Place, Product, PublishedListing, UserProfile } from '../domain/types';
import { api } from '../services';

export type AddResult = 'added' | 'conflict';
export type OrdersSegment = 'BOOKINGS' | 'DELIVERIES';

interface CartTotals {
  count: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

interface AppContextValue {
  profile: UserProfile | null;
  orders: Order[];
  cart: Cart | null;
  cartTotals: CartTotals;
  /** Returns 'conflict' (and does nothing) when the product is from a different merchant. */
  addToCart: (p: Product) => AddResult;
  replaceCartWith: (p: Product) => void;
  /** Product waiting on the "Start a new cart?" decision, if any. */
  pendingConflict: Product | null;
  setPendingConflict: (p: Product | null) => void;
  /** true = start a new cart with the pending product; false = keep the current cart. */
  resolveConflict: (startNew: boolean) => void;
  changeQty: (productId: string, delta: number) => void;
  clearCart: () => void;
  placeOrder: (deliveryNote: string) => Promise<Order>;
  createParcel: (pickup: string, dropoff: string, tier: ParcelTier) => Promise<Order>;
  requestPlacePickup: (place: Place, instruction: string) => Promise<Order>;
  acceptAndDispatch: (orderId: string) => Promise<void>;
  refreshOrders: () => Promise<void>;
  refreshProfile: () => Promise<void>;

  // ---- service & stay bookings (no cart)
  bookings: Booking[];
  createBooking: (draft: BookingDraft) => Promise<Booking>;
  refreshBookings: () => Promise<void>;
  /** Orders tab: which list is showing, and the QR pass that should be open (set right after booking). */
  ordersSegment: OrdersSegment;
  setOrdersSegment: (s: OrdersSegment) => void;
  qrBooking: Booking | null;
  openQr: (b: Booking | null) => void;

  // ---- merchant publishing (My Business -> Explore)
  publishFromCaption: (caption: string, near: LatLng) => Promise<PublishedListing>;
  /** Bumps whenever listings change so Explore reloads its nearby data. */
  dataVersion: number;
  /** Explore centres on this place once it is loaded (set after publishing). */
  focusPlaceId: string | null;
  clearFocus: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<Cart | null>(null);
  const [pendingConflict, setPendingConflict] = useState<Product | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [ordersSegment, setOrdersSegment] = useState<OrdersSegment>('BOOKINGS');
  const [qrBooking, openQr] = useState<Booking | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  const [focusPlaceId, setFocusPlaceId] = useState<string | null>(null);

  const refreshOrders = useCallback(async () => setOrders(await api.listOrders()), []);
  const refreshProfile = useCallback(async () => setProfile(await api.getProfile()), []);
  const refreshBookings = useCallback(async () => setBookings(await api.listBookings()), []);

  useEffect(() => {
    refreshProfile().catch(() => undefined);
    refreshOrders().catch(() => undefined);
    refreshBookings().catch(() => undefined);
  }, [refreshProfile, refreshOrders, refreshBookings]);

  const cartFor = (p: Product): Cart => ({
    merchantId: p.merchantId,
    merchantName: p.merchantName,
    pickupAddress: p.merchantArea,
    deliveryFee: p.deliveryFee,
    etaMins: p.etaMins,
    routeKm: p.routeKm,
    lines: [{ product: p, qty: 1 }],
  });

  const addToCart = useCallback(
    (p: Product): AddResult => {
      if (cart && cart.merchantId !== p.merchantId) return 'conflict';
      setCart((prev) => {
        if (!prev) return cartFor(p);
        const existing = prev.lines.find((l) => l.product.id === p.id);
        const lines = existing
          ? prev.lines.map((l) => (l.product.id === p.id ? { ...l, qty: l.qty + 1 } : l))
          : [...prev.lines, { product: p, qty: 1 }];
        return { ...prev, lines };
      });
      return 'added';
    },
    [cart],
  );

  const replaceCartWith = useCallback((p: Product) => setCart(cartFor(p)), []);

  const resolveConflict = useCallback(
    (startNew: boolean) => {
      if (startNew && pendingConflict) setCart(cartFor(pendingConflict));
      setPendingConflict(null);
    },
    [pendingConflict],
  );

  const changeQty = useCallback((productId: string, delta: number) => {
    setCart((prev) => {
      if (!prev) return prev;
      const lines = prev.lines
        .map((l) => (l.product.id === productId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0);
      return lines.length ? { ...prev, lines } : null;
    });
  }, []);

  const clearCart = useCallback(() => setCart(null), []);

  const cartTotals = useMemo<CartTotals>(() => {
    if (!cart) return { count: 0, subtotal: 0, deliveryFee: 0, total: 0 };
    const count = cart.lines.reduce((s, l) => s + l.qty, 0);
    const subtotal = cart.lines.reduce((s, l) => s + l.product.price * l.qty, 0);
    return { count, subtotal, deliveryFee: cart.deliveryFee, total: subtotal + cart.deliveryFee };
  }, [cart]);

  const placeOrder = useCallback(async (deliveryNote: string) => {
    if (!cart) throw new Error('Cart is empty');
    const order = await api.placeStoreOrder(cart, deliveryNote);
    setCart(null);
    await Promise.all([refreshOrders(), refreshProfile()]);
    return order;
  }, [cart, refreshOrders, refreshProfile]);

  const createParcel = useCallback(
    async (pickup: string, dropoff: string, tier: ParcelTier) => {
      const order = await api.createParcelOrder(pickup, dropoff, tier);
      await refreshOrders();
      return order;
    },
    [refreshOrders],
  );

  const requestPlacePickup = useCallback(
    async (place: Place, instruction: string) => {
      const order = await api.requestPlacePickup(place, instruction);
      await Promise.all([refreshOrders(), refreshProfile()]);
      return order;
    },
    [refreshOrders, refreshProfile],
  );

  const createBooking = useCallback(
    async (draft: BookingDraft) => {
      const booking = await api.createBooking(draft);
      await Promise.all([refreshBookings(), refreshProfile()]);
      setOrdersSegment('BOOKINGS');
      openQr(booking); // the Orders tab shows the pass as soon as it opens
      return booking;
    },
    [refreshBookings, refreshProfile],
  );

  const publishFromCaption = useCallback(async (caption: string, near: LatLng) => {
    const listing = await api.publishFromCaption(caption, near);
    setDataVersion((v) => v + 1);
    setFocusPlaceId(listing.placeId);
    return listing;
  }, []);

  const clearFocus = useCallback(() => setFocusPlaceId(null), []);

  const acceptAndDispatch = useCallback(
    async (orderId: string) => {
      await api.acceptAndDispatch(orderId);
      await refreshOrders();
    },
    [refreshOrders],
  );

  const value: AppContextValue = {
    profile,
    orders,
    cart,
    cartTotals,
    addToCart,
    replaceCartWith,
    pendingConflict,
    setPendingConflict,
    resolveConflict,
    changeQty,
    clearCart,
    placeOrder,
    createParcel,
    requestPlacePickup,
    acceptAndDispatch,
    refreshOrders,
    refreshProfile,
    bookings,
    createBooking,
    refreshBookings,
    ordersSegment,
    setOrdersSegment,
    qrBooking,
    openQr,
    publishFromCaption,
    dataVersion,
    focusPlaceId,
    clearFocus,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
