import type { Hub, LatLng, NearbyData, Place, Product, ServiceMode, ServiceOffering } from '../domain/types';
import { haversineKm } from '../lib/geo';
import { CATEGORIES, getCategory } from './categories';

/**
 * Sample data for ANY location.
 *
 * The world is split into ~2 km grid cells. Each cell is filled by a seeded random generator, so the
 * same streets always get the same places (stable while you test), and walking into a new cell reveals
 * new places instead of reshuffling the ones around you. Everything is made up: names are generic and
 * none of these are real businesses. A real backend replaces this with a PostGIS "nearby" query.
 */

const CELL = 0.02; // degrees, about 2.2 km
const DEMO_PHONE = process.env.EXPO_PUBLIC_DEMO_SELLER_PHONE ?? '';

// ---------------------------------------------------------------- random helpers

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rng = () => number;
const pick = <T,>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)];
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

function shuffled<T>(rng: Rng, arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- name pools

const OWNERS = ['Ngozi', 'Emeka', 'Bisi', 'Tunde', 'Amina', 'Chidi', 'Funke', 'Ibrahim', 'Halima', 'Obinna', 'Ada', 'Segun', 'Kemi', 'Musa', 'Zainab', 'Uche', 'Folake', 'Yusuf', 'Chioma', 'Dayo', 'Hauwa', 'Ifeanyi', 'Titi', 'Sadiq'];
const ADJ = ['Royal', 'Golden', 'Prime', 'Elite', 'Grace', 'Unity', 'Hope', 'Rapid', 'Fresh', 'Classic', 'Supreme', 'Faith', 'Victory', 'Bright', 'Star', 'Crown', 'Pearl', 'Delight', 'Choice', 'Express'];
const STREETS = ['Unity Road', 'Market Street', 'Freedom Avenue', 'Airport Road', 'Station Road', 'Church Street', 'Peace Close', 'Ring Road', 'Garden Avenue', 'Independence Way', 'Marina Road', 'Hospital Road'];

const NAMES: Record<string, string[]> = {
  provision_stores: ["{o}'s Provision Store", '{a} Provisions & Stores', '{a} Mini Mart', '{o} & Sons Supermarket'],
  boutique: ['{a} Boutique', "{o}'s Fashion House", 'House of {o}', '{a} Styles & Fabrics'],
  beauty_studios: ['{a} Beauty Studio', "{o}'s Hair & Beauty", '{a} Glow Salon', 'Studio {o} Makeover'],
  barber_shop: ['{a} Barbers', "{o}'s Barbing Salon", 'Fresh Cut Barbershop', '{a} Cuts & Trims'],
  electronics: ['{a} Electronics', '{o} Power & Gadgets', '{a} Tech Hub', '{o} Solar & Electricals'],
  phones_accessories: ['{a} Phones & Accessories', '{o} Mobile Hub', '{a} Gadget Palace', 'Phone Planet {o}'],
  design_print: ['{a} Prints & Designs', '{o} Graphics & Print', '{a} Print Studio', 'Quick Print {o}'],
  restaurants: ["{o}'s Kitchen", '{a} Restaurant', 'Mama {o} Buka', '{a} Grill & Suya Spot'],
  bar_lounges: ['{a} Lounge', "{o}'s Joint Bar", '{a} Bar & Grill', 'The {a} Spot'],
  groceries_stores: ['{a} Fresh Groceries', "{o}'s Fresh Market", '{a} Supermart', 'Green {o} Grocers'],
  foodstuff_vendors: ["{o}'s Foodstuff Stall", '{a} Foodstuff Vendors', 'Mama {o} Foodstuff', '{a} Grains & Tubers'],
  vulcanizers: ['{o} Vulcanizer', '{a} Tyre Repair', "{o}'s Tyre Point", 'Quick Fix Vulcanizing'],
  gas_stations: ['{a} Filling Station', '{o} Petrol & Gas Station', '{a} Fuel Depot', 'Cooking Gas Hub {o}'],
  hospital: ['{a} General Hospital', '{o} Memorial Clinic', '{a} Medical Centre', 'Community Health Centre'],
  hotels: ['{a} Hotel & Suites', 'Hotel {o}', '{a} Luxury Lodge', '{a} Guest Inn'],
  school: ['{a} Primary School', '{o} Memorial College', '{a} Nursery & Primary', '{a} International School'],
  police_station: ['Divisional Police Station', 'Police Post', '{a} Police Division', 'Area Command Police'],
  transport_terminals: ['{a} Motor Park', '{o} Bus Terminal', '{a} Transport Terminal', 'Central Motor Park'],
  plazas: ['{a} Plaza', '{o} Shopping Complex', '{a} Mall', '{a} Business Centre'],
};

const TAGS: Record<string, string[]> = {
  provision_stores: ['noodles', 'milk', 'biscuits', 'toiletries', 'drinks', 'cereal', 'sugar', 'detergent'],
  boutique: ['dress', 'shoes', 'bags', 'native wear', 'ankara', 'shirts', 'jeans', 'accessories'],
  beauty_studios: ['braids', 'makeup', 'nails', 'hair', 'wig', 'pedicure', 'facial', 'lashes'],
  barber_shop: ['haircut', 'beard', 'shave', 'dreadlocks', 'kids cut'],
  electronics: ['power bank', 'inverter', 'solar', 'charger', 'laptop', 'television', 'speaker', 'generator', 'cables', 'bulbs'],
  phones_accessories: ['iphone', 'samsung', 'tecno', 'infinix', 'phone repair', 'screen protector', 'earbuds', 'phone case', 'airtime', 'smartwatch'],
  design_print: ['business cards', 'banners', 'flyers', 't-shirt printing', 'branding', 'logo design', 'stickers', 'photocopy'],
  restaurants: ['jollof rice', 'pounded yam', 'suya', 'shawarma', 'fried rice', 'pepper soup', 'amala', 'chicken'],
  bar_lounges: ['drinks', 'beer', 'cocktails', 'pepper soup', 'grill', 'football', 'music'],
  groceries_stores: ['vegetables', 'fruits', 'eggs', 'rice', 'tomatoes', 'fresh fish', 'bread'],
  foodstuff_vendors: ['garri', 'beans', 'yam', 'palm oil', 'rice', 'plantain', 'groundnut oil', 'crayfish'],
  vulcanizers: ['tyre repair', 'puncture', 'wheel balancing', 'tyre pressure', 'tubeless'],
  gas_stations: ['petrol', 'diesel', 'cooking gas', 'lubricants', 'atm'],
  hospital: ['emergency', 'pharmacy', 'maternity', 'laboratory', 'clinic', '24 hours'],
  hotels: ['rooms', 'suites', 'conference hall', 'restaurant', 'swimming pool', 'wifi'],
  school: ['nursery', 'primary', 'secondary', 'creche', 'admission'],
  police_station: ['emergency', 'report', 'patrol', 'security'],
  transport_terminals: ['buses', 'taxis', 'interstate', 'tickets', 'parcel'],
  plazas: ['shops', 'offices', 'food court', 'parking', 'atm'],
};

/** [opens, closes] in hours. Close above 24 runs past midnight. [0, 24] = open 24 hours. */
const HOURS: Record<string, [number, number]> = {
  provision_stores: [7, 21], boutique: [9, 19], beauty_studios: [9, 19], barber_shop: [8, 21], electronics: [9, 19], phones_accessories: [9, 20],
  design_print: [8, 18], restaurants: [9, 22], bar_lounges: [15, 26], groceries_stores: [7, 20], foodstuff_vendors: [6, 18],
  vulcanizers: [7, 19],
  gas_stations: [0, 24], hospital: [0, 24], hotels: [0, 24], school: [7, 16], police_station: [0, 24], transport_terminals: [5, 22], plazas: [8, 20],
};

// ---------------------------------------------------------------- product catalogs

interface Item {
  title: string;
  price: number;
  desc?: string;
  specs?: string[];
}

const CATALOG: Record<string, Item[]> = {
  provision_stores: [
    { title: 'Instant noodles (carton of 40)', price: 9500 },
    { title: 'Powdered milk 400g tin', price: 4200 },
    { title: 'Spaghetti 500g (pack of 20)', price: 12500 },
    { title: 'Vegetable oil 3L', price: 8200 },
    { title: 'Granulated sugar 1kg', price: 1800 },
    { title: 'Detergent powder 2kg', price: 4500 },
    { title: 'Bottled water 75cl (pack of 12)', price: 2400 },
  ],
  boutique: [
    { title: 'Ankara two-piece set', price: 18500 },
    { title: "Men's native wear (senator)", price: 24000 },
    { title: 'Sneakers (unisex)', price: 15500 },
    { title: 'Leather handbag', price: 12000 },
    { title: 'Plain T-shirt (pack of 3)', price: 9000 },
    { title: 'Slim-fit jeans', price: 11000 },
    { title: 'Ladies sandals', price: 7500 },
  ],
  beauty_studios: [
    { title: 'Hair extension pack (braiding)', price: 6500 },
    { title: 'Shea butter 250g', price: 2500 },
    { title: 'Gel nail polish set', price: 8500 },
    { title: 'Lace front wig', price: 45000 },
    { title: 'Makeup brush set', price: 7000 },
    { title: 'Hair relaxer kit', price: 4800 },
    { title: 'Edge control gel', price: 2200 },
  ],
  barber_shop: [
    { title: 'Rechargeable hair clipper', price: 14500 },
    { title: 'Beard oil 50ml', price: 3500 },
    { title: 'Hair cream 250g', price: 2800 },
    { title: 'Barber cape + comb set', price: 4500 },
    { title: 'Aftershave balm', price: 3200 },
    { title: 'Razor blades (pack of 20)', price: 1800 },
  ],
  electronics: [
    { title: '20,000mAh power bank 22.5W fast charge', price: 21500, specs: ['Capacity: 20,000mAh', 'Output: 22.5W fast charge', 'Ports: USB-C + 2x USB-A', 'Warranty: 6 months'], desc: 'Compact 20,000mAh power bank with fast charging and a USB-C input. Charges a typical phone about four times.' },
    { title: '20,000mAh power bank with digital display', price: 19200, specs: ['Capacity: 20,000mAh', 'LED charge display', 'Ports: 2x USB-A', 'Warranty: 3 months'] },
    { title: '10,000mAh slim power bank', price: 12500 },
    { title: '1.5kVA pure sine wave inverter', price: 185000, specs: ['Rating: 1.5kVA / 24V', 'Pure sine wave output', 'Overload + short-circuit protection', 'Warranty: 12 months'], desc: 'Pure sine wave inverter for homes and small shops. Quiet operation with overload and short-circuit protection.' },
    { title: 'Rechargeable LED lantern', price: 8500 },
    { title: 'Bluetooth speaker (portable)', price: 16500 },
    { title: 'Extension socket (4-way, surge)', price: 5500 },
    { title: 'LED bulbs (pack of 6)', price: 7200 },
    { title: 'Solar panel 100W', price: 68000 },
  ],
  phones_accessories: [
    { title: 'Wireless earbuds', price: 14500 },
    { title: 'Fast charger 20W + cable', price: 6500 },
    { title: 'Phone case (assorted)', price: 3500 },
    { title: 'Tempered screen protector', price: 2000 },
    { title: 'Fitness smartwatch', price: 25000 },
    { title: 'Phone tripod stand', price: 5500 },
    { title: 'Memory card 128GB', price: 9500 },
    { title: 'Android smartphone 128GB', price: 145000 },
  ],
  design_print: [
    { title: 'Business cards (100 pcs)', price: 6500 },
    { title: 'Custom T-shirt print', price: 5500 },
    { title: 'Vinyl banner (6x3 ft)', price: 12000 },
    { title: 'Flyers A5 (200 pcs)', price: 14000 },
    { title: 'Custom mug print', price: 4500 },
    { title: 'Sticker sheets (50 pcs)', price: 6000 },
    { title: 'ID card print + lamination', price: 2500 },
  ],
  restaurants: [
    { title: 'Jollof rice & chicken', price: 4500 },
    { title: 'Pounded yam & egusi soup', price: 5500 },
    { title: 'Suya platter', price: 6000 },
    { title: 'Chicken shawarma', price: 3500 },
    { title: 'Fried rice & turkey', price: 5800 },
    { title: 'Assorted pepper soup', price: 4800 },
    { title: 'Amala & ewedu with beef', price: 4200 },
  ],
  bar_lounges: [
    { title: 'Assorted drinks (6 bottles)', price: 9000 },
    { title: 'Grilled chicken platter', price: 7500 },
    { title: 'Peppered snail', price: 6500 },
    { title: 'Cocktail pitcher', price: 12000 },
    { title: 'Chilled malt (crate of 12)', price: 8500 },
    { title: 'Catfish pepper soup', price: 7000 },
  ],
  groceries_stores: [
    { title: 'Fresh tomatoes (basket)', price: 9500 },
    { title: 'Rice 5kg', price: 9800 },
    { title: 'Eggs (crate of 30)', price: 5200 },
    { title: 'Mixed fruit basket', price: 8500 },
    { title: 'Fresh vegetables bundle', price: 3500 },
    { title: 'Large loaf of bread', price: 1800 },
    { title: 'Whole frozen chicken', price: 7500 },
  ],
  foodstuff_vendors: [
    { title: 'Garri 5kg (white)', price: 4800 },
    { title: 'Brown beans 5kg', price: 9500 },
    { title: 'Palm oil 2L', price: 6500 },
    { title: 'Yam tubers (3 medium)', price: 6000 },
    { title: 'Plantain bunch', price: 3500 },
    { title: 'Groundnut oil 3L', price: 8800 },
    { title: 'Dried crayfish 250g', price: 4500 },
  ],
};

// Hotels also sell room-service add-ons (hybrid storefront: a stay plus things to buy).
CATALOG.hotels = [
  { title: 'Poolside grilled platter (room service)', price: 14500 },
  { title: 'Breakfast buffet add-on (2 persons)', price: 9000 },
  { title: 'Chilled wine & fruit basket', price: 18000 },
];

interface ServiceItem {
  title: string;
  price: number;
  minutes: number | null;
  mode: ServiceMode;
  homeFee?: number;
  desc?: string;
}

/** Bookable offerings. SERVICE: in-shop, home-call or both. STAY: rooms and lounge tables. No cart for these. */
const SERVICES: Record<string, ServiceItem[]> = {
  beauty_studios: [
    { title: 'Knotless Braids', price: 18500, minutes: 180, mode: 'BOTH', homeFee: 3000, desc: 'Neat, lightweight knotless braids. Visit the studio or book a specialist to come to you.' },
    { title: 'Soft Glam Makeup + Lash Extension', price: 18000, minutes: 120, mode: 'BOTH', homeFee: 3500 },
    { title: 'Gel Manicure & Pedicure', price: 12000, minutes: 75, mode: 'IN_SHOP' },
    { title: 'Bridal Trial Makeup', price: 35000, minutes: 120, mode: 'BOTH', homeFee: 4000 },
    { title: 'Wash, Treatment & Blow-Dry', price: 9500, minutes: 60, mode: 'IN_SHOP' },
  ],
  barber_shop: [
    { title: 'Executive Skin Fade + Beard Sculpt', price: 5000, minutes: 45, mode: 'BOTH', homeFee: 2000 },
    { title: 'Classic Haircut', price: 3500, minutes: 30, mode: 'BOTH', homeFee: 2000 },
    { title: 'Kids Cut', price: 2500, minutes: 30, mode: 'IN_SHOP' },
    { title: 'Hot Towel Shave', price: 4000, minutes: 30, mode: 'IN_SHOP' },
    { title: 'Dreadlock Retwist', price: 12000, minutes: 120, mode: 'IN_SHOP' },
  ],
  design_print: [
    { title: '1-on-1 Brand Logo & Packaging Design', price: 15000, minutes: 60, mode: 'IN_SHOP' },
    { title: 'Same-Day Banner Print Slot', price: 12000, minutes: 45, mode: 'IN_SHOP' },
    { title: 'Business Card Design Session', price: 8000, minutes: 45, mode: 'IN_SHOP' },
    { title: 'On-Site Branding Consultation', price: 10000, minutes: 60, mode: 'BOTH', homeFee: 2500 },
  ],
  vulcanizers: [
    { title: 'Tubeless Puncture Repair & Wheel Balancing', price: 3500, minutes: 30, mode: 'BOTH', homeFee: 1500 },
    { title: 'Mobile Puncture Repair (We Come To You)', price: 2500, minutes: 30, mode: 'HOME_CALL', homeFee: 1500, desc: 'A mobile crew comes to your car. No need to drive on a flat tyre.' },
    { title: 'Wheel Alignment & Tyre Pressure Check', price: 6000, minutes: 45, mode: 'IN_SHOP' },
  ],
  hotels: [
    { title: 'Deluxe King Suite (Breakfast Included)', price: 48000, minutes: null, mode: 'STAY' },
    { title: 'Standard Double Room', price: 28000, minutes: null, mode: 'STAY' },
    { title: 'Executive Studio Short-Let', price: 55000, minutes: null, mode: 'STAY' },
  ],
  bar_lounges: [
    { title: 'VIP Sunset Table + Pitcher Reservation', price: 25000, minutes: 180, mode: 'STAY' },
    { title: 'Rooftop Group Table (up to 8)', price: 45000, minutes: 240, mode: 'STAY' },
  ],
};

const BLURBS: Record<string, string[]> = {
  gas_stations: ['PMS, diesel & cooking gas refill station', 'Fuel, lubricants & ATM on site'],
  hospital: ['24/7 Emergency & Out-Patient Clinic', 'General hospital with pharmacy & laboratory', 'Maternity, paediatrics & emergency care'],
  hotels: ['Boutique hotel & short-stay rooms', 'Comfortable rooms, restaurant & conference hall', 'Suites with wifi, parking & pool'],
  vulcanizers: ['Puncture patch, alignment & air check', 'Tyre repair, wheel balancing & inflation'],
  school: ['Primary & secondary campus', 'Nursery, primary & STEM programmes'],
  police_station: ['Community safety & patrol station', 'Report incidents & request assistance'],
  transport_terminals: ['Inter-district & BRT commuter hub', 'Buses, taxis & interstate transport'],
  plazas: ['Commercial arcade & parking complex', 'Shops, offices, food court & ATM'],
};
const LISTING_BLURB = 'Local business listed on Google Places';

const ACTIVE_MINS = [1, 5, 12, 20, 45, 90];
const activeLabel = (m: number) => (m <= 2 ? 'Active now' : m < 60 ? `Active ${m} mins ago` : `Active ${Math.round(m / 60)} hr ago`);

// ---------------------------------------------------------------- base (location-independent) cells

type BasePlace = Omit<Place, 'distanceKm'>;
type BaseProduct = Omit<Product, 'distanceKm' | 'routeKm' | 'deliveryFee' | 'etaMins'>;
type BaseService = Omit<ServiceOffering, 'distanceKm' | 'homeTravelFee'>;
interface BaseCell {
  places: BasePlace[];
  products: BaseProduct[];
  services: BaseService[];
  hub: { id: string; label: string; coordinate: LatLng };
}

const cellCache = new Map<string, BaseCell>();

/** "My store" (the demo merchant used by the My Business tab) lives near wherever testing starts. */
let home: { key: string; anchor: LatLng } | null = null;
const cellKeyOf = (c: LatLng) => `${Math.floor(c.latitude / CELL)}:${Math.floor(c.longitude / CELL)}`;

function ensureHome(center: LatLng) {
  if (!home || haversineKm(home.anchor, center) > 6) home = { key: cellKeyOf(center), anchor: center };
}

function makeProducts(rng: Rng, place: BasePlace, items: Item[], count: number, mustHaveFirst: boolean): BaseProduct[] {
  const cat = getCategory(place.categoryId);
  const chosen = mustHaveFirst ? [items[0], ...shuffled(rng, items.slice(1)).slice(0, count - 1)] : shuffled(rng, items).slice(0, count);
  return chosen.map((it, k) => {
    const factor = 0.9 + rng() * 0.2;
    const price = it.price >= 5000 ? roundTo(it.price * factor, 100) : roundTo(it.price * factor, 50);
    const low = rng() < 0.2;
    const left = low ? `Low stock (${2 + Math.floor(rng() * 4)} left)` : 'In Stock';
    return {
      id: `${place.id}_${k}`,
      placeId: place.id,
      merchantId: place.id,
      merchantName: place.name,
      merchantArea: place.address,
      categoryId: place.categoryId,
      title: it.title,
      price,
      stock: left,
      stockLevel: low ? 'LOW_STOCK' : 'IN_STOCK',
      description: it.desc ?? `Sold by ${place.name}. Freshly stocked: ask the seller about brands, sizes and bulk prices.`,
      specs: it.specs ?? [`Category: ${cat.label}`, 'Delivered by a NodeLink hub rider', 'Ask the seller about bulk prices'],
      sellerPhone: DEMO_PHONE,
      lastActive: activeLabel(place.lastActiveMins),
      coordinate: place.coordinate,
      icon: cat.icon,
      accent: cat.color,
    };
  });
}

function makeServices(rng: Rng, place: BasePlace, count: number): BaseService[] {
  const cat = getCategory(place.categoryId);
  const items = SERVICES[place.categoryId] ?? [];
  return shuffled(rng, items).slice(0, Math.min(count, items.length)).map((it, k) => {
    const price = roundTo(it.price * (0.92 + rng() * 0.16), it.price >= 5000 ? 100 : 50);
    const homeFee = it.mode === 'BOTH' || it.mode === 'HOME_CALL' ? roundTo((it.homeFee ?? 2000) * (0.9 + rng() * 0.2), 100) : 0;
    const kind: 'SERVICE' | 'STAY' = cat.offering === 'STAY' ? 'STAY' : 'SERVICE';
    const how = it.mode === 'BOTH' ? 'In-shop or home service' : it.mode === 'HOME_CALL' ? 'Home service only' : it.mode === 'IN_SHOP' ? 'In-shop only' : 'Reservation';
    return {
      id: `${place.id}_s${k}`,
      placeId: place.id,
      merchantId: place.id,
      merchantName: place.name,
      merchantArea: place.address,
      categoryId: place.categoryId,
      kind,
      title: it.title,
      price,
      durationMinutes: it.minutes,
      mode: it.mode,
      homeServiceBaseFee: homeFee,
      depositPct: 30,
      description: it.desc ?? `${it.title} at ${place.name}. Pick a slot, then pay in full, put down a 30% deposit, or pay at the venue.`,
      specs: [it.minutes ? `Duration: ${it.minutes} mins` : 'Per night / per table', how, 'Free to cancel before your slot'],
      sellerPhone: DEMO_PHONE,
      coordinate: place.coordinate,
      icon: cat.icon,
      accent: cat.color,
    };
  });
}

function buildCell(ci: number, cj: number, isHome: boolean): BaseCell {
  const rng = mulberry32(hash(`cell:${ci}:${cj}`));
  const places: BasePlace[] = [];
  const products: BaseProduct[] = [];
  const services: BaseService[] = [];
  const seenCatalog = new Set<string>();

  const spawn = (categoryId: string, nameOverride?: string, tagsOverride?: string[], forceSource?: 'nodelink' | 'google') => {
    const cat = getCategory(categoryId);
    const idx = places.length;
    const id = `pl_${ci}_${cj}_${idx}`;
    const coordinate: LatLng = {
      latitude: ci * CELL + (0.08 + rng() * 0.84) * CELL,
      longitude: cj * CELL + (0.08 + rng() * 0.84) * CELL,
    };
    const name = nameOverride ?? pick(rng, NAMES[categoryId]).replace('{o}', pick(rng, OWNERS)).replace('{a}', pick(rng, ADJ));
    // The first catalog business of each kind in a cell is always onboarded, so every category has product cards.
    const first = cat.catalog && !seenCatalog.has(categoryId);
    if (cat.catalog) seenCatalog.add(categoryId);
    const source = forceSource ?? (cat.catalog && (first || rng() < 0.55) ? 'nodelink' : 'google');

    const [o, c] = HOURS[categoryId];
    const jitter = o === 0 && c === 24 ? 0 : Math.floor(rng() * 3) - 1;
    const place: BasePlace = {
      id,
      name,
      categoryId,
      coordinate,
      address: `${1 + Math.floor(rng() * 80)} ${pick(rng, STREETS)}`,
      source,
      rating: Math.round((3.4 + rng() * 1.5) * 10) / 10,
      reviewCount: 5 + Math.floor(rng() * 300),
      opensAt: Math.max(0, (o + jitter) * 60),
      closesAt: o === 0 && c === 24 ? 1440 : (c + jitter) * 60,
      phone: DEMO_PHONE,
      tags: tagsOverride ?? shuffled(rng, TAGS[categoryId]).slice(0, 2 + Math.floor(rng() * 3)),
      kind: cat.offering,
      blurb: BLURBS[categoryId] ? pick(rng, BLURBS[categoryId]) : LISTING_BLURB,
      lastActiveMins: source === 'nodelink' ? pick(rng, ACTIVE_MINS) : 0,
    };
    places.push(place);

    if (source === 'nodelink') {
      if (cat.offering === 'PRODUCT' && CATALOG[categoryId]) {
        const made = makeProducts(rng, place, CATALOG[categoryId], 3 + Math.floor(rng() * 3), categoryId === 'electronics' && rng() < 0.8);
        products.push(...made);
        place.blurb = [...made].sort((a, b) => a.price - b.price)[0].title;
      } else if ((cat.offering === 'SERVICE' || cat.offering === 'STAY') && SERVICES[categoryId]) {
        const made = makeServices(rng, place, cat.offering === 'STAY' ? 2 : 2 + Math.floor(rng() * 2));
        services.push(...made);
        place.blurb = [...made].sort((a, b) => a.price - b.price)[0].title;
        // Hybrid storefront: the same merchant also sells a few retail add-ons you can put in the cart.
        if (CATALOG[categoryId]) products.push(...makeProducts(rng, place, CATALOG[categoryId], 1 + Math.floor(rng() * 3), false));
      }
    }
  };

  // Baseline coverage so every category shows up in every cell.
  for (const cat of CATEGORIES) {
    const n = cat.catalog ? 2 : 1;
    for (let k = 0; k < n; k++) spawn(cat.id);
  }
  // A guaranteed solar/inverter repair listing, plus random extras for variety.
  spawn('electronics', `${pick(rng, ADJ)} Solar & Inverter Repair Centre`, ['solar', 'inverter', 'repair', 'generator', 'batteries'], 'google');
  for (let k = 0; k < 8; k++) spawn(pick(rng, CATEGORIES).id);

  if (isHome && home) {
    const cat = getCategory('electronics');
    const place: BasePlace = {
      id: 'm-banex',
      name: 'Banex Power & Gadgets',
      categoryId: 'electronics',
      coordinate: { latitude: home.anchor.latitude + 0.0025, longitude: home.anchor.longitude + 0.002 },
      address: 'Suite 18, Plaza Complex',
      source: 'nodelink',
      rating: 4.7,
      reviewCount: 128,
      opensAt: 8 * 60,
      closesAt: 20 * 60,
      phone: DEMO_PHONE,
      tags: ['power bank', 'solar', 'charger', 'inverter', 'earbuds'],
      kind: 'PRODUCT',
      blurb: '20,000mAh power bank 22.5W fast charge',
      lastActiveMins: 5,
    };
    places.push(place);
    const pb = CATALOG.electronics[0];
    const mk = (k: number, it: Item, price: number): BaseProduct => ({
      id: `m-banex_${k}`, placeId: place.id, merchantId: place.id, merchantName: place.name, merchantArea: place.address,
      categoryId: 'electronics', title: it.title, price, stock: 'In Stock', stockLevel: 'IN_STOCK',
      description: it.desc ?? `Sold by ${place.name}.`, specs: it.specs ?? [`Category: ${cat.label}`, 'Delivered by a NodeLink hub rider'],
      sellerPhone: DEMO_PHONE, lastActive: activeLabel(5), coordinate: place.coordinate, icon: cat.icon, accent: cat.color,
    });
    products.push(mk(0, pb, 21500), mk(1, { title: 'Wireless earbuds' }  as Item, 14500), mk(2, { title: 'Fast charger 20W + cable' } as Item, 6500), mk(3, { title: 'LED bulbs (pack of 6)' } as Item, 7200));
  }

  return {
    places,
    products,
    services,
    hub: {
      id: `hub_${ci}_${cj}`,
      label: `NodeLink Hub • ${6 + Math.floor(rng() * 8)} Riders`,
      coordinate: { latitude: ci * CELL + (0.3 + rng() * 0.4) * CELL, longitude: cj * CELL + (0.3 + rng() * 0.4) * CELL },
    },
  };
}

function baseCell(ci: number, cj: number): BaseCell {
  const key = `${ci}:${cj}`;
  const isHome = home?.key === key;
  const cacheKey = isHome ? `${key}:home` : key;
  let c = cellCache.get(cacheKey);
  if (!c) {
    c = buildCell(ci, cj, isHome);
    cellCache.set(cacheKey, c);
  }
  return c;
}

// ---------------------------------------------------------------- public API

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Delivery quote for a product `d` km away. Also used for listings published from a caption. */
export function decorateProduct(prod: BaseProduct, d: number): Product {
  const routeKm = Math.max(0.3, round1(d * 1.3));
  return { ...prod, distanceKm: round2(d), routeKm, deliveryFee: roundTo(900 + 250 * routeKm, 50), etaMins: Math.round(10 + routeKm * 6) };
}

/** Distance and specialist travel fee (only for offerings that come to you) for a service `d` km away. */
export function decorateService(svc: BaseService, d: number): ServiceOffering {
  const home = svc.mode === 'BOTH' || svc.mode === 'HOME_CALL';
  return { ...svc, distanceKm: round2(d), homeTravelFee: home ? Math.max(1500, roundTo(svc.homeServiceBaseFee + d * 300, 100)) : 0 };
}

export type { BasePlace, BaseProduct, BaseService };

/** Everything within `radiusKm` of `center`, nearest first, with distances and delivery quotes filled in. */
export function generateNearby(center: LatLng, radiusKm: number): NearbyData {
  ensureHome(center);
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.max(0.2, Math.cos((center.latitude * Math.PI) / 180)));
  const i0 = Math.floor((center.latitude - dLat) / CELL);
  const i1 = Math.floor((center.latitude + dLat) / CELL);
  const j0 = Math.floor((center.longitude - dLng) / CELL);
  const j1 = Math.floor((center.longitude + dLng) / CELL);

  const places: Place[] = [];
  const products: Product[] = [];
  const services: ServiceOffering[] = [];
  const hubs: Hub[] = [];
  const dist = new Map<string, number>();

  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const cell = baseCell(i, j);
      const hd = haversineKm(center, cell.hub.coordinate);
      if (hd <= radiusKm * 1.5) hubs.push({ ...cell.hub, distanceKm: round2(hd) });
      for (const bp of cell.places) {
        const d = haversineKm(center, bp.coordinate);
        if (d > radiusKm) continue;
        dist.set(bp.id, d);
        places.push({ ...bp, distanceKm: round2(d) });
      }
      for (const prod of cell.products) {
        const d = dist.get(prod.placeId);
        if (d != null) products.push(decorateProduct(prod, d));
      }
      for (const svc of cell.services) {
        const d = dist.get(svc.placeId);
        if (d != null) services.push(decorateService(svc, d));
      }
    }
  }

  places.sort((a, b) => a.distanceKm - b.distanceKm);
  const capped = places.slice(0, 320);
  const keep = new Set(capped.map((p) => p.id));
  products.sort((a, b) => a.distanceKm - b.distanceKm);
  services.sort((a, b) => a.distanceKm - b.distanceKm);
  hubs.sort((a, b) => a.distanceKm - b.distanceKm);

  return {
    center,
    radiusKm,
    places: capped,
    products: products.filter((p) => keep.has(p.placeId)),
    services: services.filter((x) => keep.has(x.placeId)),
    hubs,
  };
}
