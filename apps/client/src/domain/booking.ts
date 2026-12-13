import type { Booking, FulfillmentMode, PaymentOption, ServiceOffering, TimeSlot } from './types';

/**
 * Everything about time slots and booking prices lives here as pure functions, so the booking sheet,
 * the feed cards and the (mock) API all agree. A real backend implements the same rules in SQL
 * against `service_bookings` (overlapping PENDING / CONFIRMED / IN_PROGRESS rows block a slot).
 */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------------------------------------------------------------- dates

export interface DateOption {
  iso: string;
  label: string;
}

/** Local calendar date as YYYY-MM-DD. */
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

/** "Today", "Tomorrow", then "Fri, Dec 11". */
export function dateLabel(d: Date, offsetDays: number): string {
  if (offsetDays === 0) return 'Today';
  if (offsetDays === 1) return 'Tomorrow';
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function dateOptions(now: Date, count = 4): DateOption[] {
  return Array.from({ length: count }, (_, i) => {
    const d = addDays(now, i);
    return { iso: toISODate(d), label: dateLabel(d, i) };
  });
}

// ---------------------------------------------------------------- slots

const SERVICE_SLOTS = ['10:00 AM', '11:30 AM', '1:00 PM', '2:30 PM', '4:00 PM', '5:30 PM'];
const HOTEL_SLOTS = ['Check-In 2:00 PM', 'Check-In 4:00 PM', 'Evening 7:00 PM'];
const LOUNGE_SLOTS = ['Evening 6:00 PM', 'Evening 7:00 PM', 'Evening 9:00 PM'];

export function slotLabelsFor(o: Pick<ServiceOffering, 'kind' | 'categoryId'>): string[] {
  if (o.kind === 'SERVICE') return SERVICE_SLOTS;
  return o.categoryId === 'bar_lounges' ? LOUNGE_SLOTS : HOTEL_SLOTS;
}

/** Minutes after midnight for "2:30 PM", "Check-In 2:00 PM", "Evening 7:00 PM". */
export function slotMinutes(label: string): number {
  const m = label.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return 0;
  let h = parseInt(m[1], 10) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + parseInt(m[2], 10);
}

export const slotKey = (offeringId: string, dateISO: string, slot: string) => `${offeringId}|${dateISO}|${slot}`;

const EMPTY: ReadonlySet<string> = new Set();

/** Slots already held by the customer's own bookings. Cancelled and no-show bookings free their slot. */
export function takenSlotKeys(bookings: ReadonlyArray<Pick<Booking, 'offeringId' | 'dateISO' | 'timeSlot' | 'status'>>): Set<string> {
  const keys = new Set<string>();
  for (const b of bookings) {
    if (b.status === 'CANCELLED' || b.status === 'NO_SHOW') continue;
    keys.add(slotKey(b.offeringId, b.dateISO, b.timeSlot));
  }
  return keys;
}

/**
 * Slots for one day. A slot is unavailable when it is in the past (or within 30 minutes), when another
 * customer already holds it (about one in five, stable per offering/day/slot), or when `taken` has it.
 */
export function daySlots(o: Pick<ServiceOffering, 'id' | 'kind' | 'categoryId'>, dateISO: string, now: Date, taken: ReadonlySet<string> = EMPTY): TimeSlot[] {
  const today = toISODate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return slotLabelsFor(o).map((label) => {
    let ok = dateISO >= today;
    if (ok && dateISO === today && slotMinutes(label) <= nowMin + 30) ok = false;
    if (ok && hash(slotKey(o.id, dateISO, label)) % 100 < 20) ok = false;
    if (ok && taken.has(slotKey(o.id, dateISO, label))) ok = false;
    return { label, available: ok };
  });
}

/** Text for cards: "Today • 4:00 PM", "Check-In Tomorrow • 2:00 PM", "Tonight • 7:00 PM", "Available in 25 mins". */
export function nextSlotLabel(o: ServiceOffering, now: Date, taken: ReadonlySet<string> = EMPTY): string {
  // Mobile crews (those that come to you) dispatch within minutes; shop-only services use normal slots.
  if (o.categoryId === 'vulcanizers' && (o.mode === 'BOTH' || o.mode === 'HOME_CALL')) return `Available in ${10 + (hash(o.id) % 25)} mins`;
  for (let i = 0; i < 4; i++) {
    const d = addDays(now, i);
    const free = daySlots(o, toISODate(d), now, taken).find((s) => s.available);
    if (!free) continue;
    const day = dateLabel(d, i);
    if (o.kind === 'SERVICE') return `${day} • ${free.label}`;
    const time = free.label.replace(/^(Check-In|Evening)\s+/i, '');
    if (o.categoryId === 'bar_lounges') return `${i === 0 ? 'Tonight' : day} • ${time}`;
    return `Check-In ${day} • ${time}`;
  }
  return 'Fully booked this week';
}

// ---------------------------------------------------------------- modes & prices

export function defaultMode(o: Pick<ServiceOffering, 'kind' | 'mode'>): FulfillmentMode {
  if (o.kind === 'STAY') return 'STAY';
  return o.mode === 'HOME_CALL' ? 'HOME_CALL' : 'IN_SHOP';
}

export const supportsHome = (o: Pick<ServiceOffering, 'mode'>) => o.mode === 'BOTH' || o.mode === 'HOME_CALL';
export const supportsShop = (o: Pick<ServiceOffering, 'mode'>) => o.mode === 'BOTH' || o.mode === 'IN_SHOP';

export const modeLabel = (m: FulfillmentMode) => (m === 'HOME_CALL' ? 'Home Service' : m === 'STAY' ? 'Stay / Venue' : 'In-Shop');

export const PAYMENT_LABEL: Record<PaymentOption, string> = {
  FULL: 'Paid in Full',
  DEPOSIT: '30% Deposit Paid',
  VENUE: 'Pay at Venue',
};

export interface BookingQuote {
  servicePrice: number;
  travelFee: number;
  total: number;
  dueNow: number;
  breakdown: string;
}

/** Full-pay, deposit and pay-at-venue amounts. Home service adds the specialist's travel fee; stays multiply by nights. */
export function quoteBooking(o: ServiceOffering, mode: FulfillmentMode, nights: number, payment: PaymentOption): BookingQuote {
  const servicePrice = o.kind === 'STAY' ? o.price * nights : o.price;
  const travelFee = mode === 'HOME_CALL' ? o.homeTravelFee : 0;
  const total = servicePrice + travelFee;
  const dueNow = payment === 'FULL' ? total : payment === 'DEPOSIT' ? Math.round((total * o.depositPct) / 100) : 0;
  const money = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');
  const breakdown =
    mode === 'HOME_CALL'
      ? `Service (${money(servicePrice)}) + Home Travel (${money(travelFee)})`
      : o.kind === 'STAY'
        ? o.categoryId === 'bar_lounges' ? 'Table Reservation' : `${nights} Night(s) Reservation`
        : 'In-Shop Appointment Total';
  return { servicePrice, travelFee, total, dueNow, breakdown };
}
