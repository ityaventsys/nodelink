import type { Category, CategoryGroup } from '../domain/types';

/** Group headings and the small caption beside them on the Preferences checklist. */
export const GROUP_META: Record<CategoryGroup, { title: string; caption: string }> = {
  business: { title: 'Business & Service Categories', caption: 'Shop & Book' },
  landmark: { title: 'Artisan Stores & Landmarks', caption: 'Stays & Map POIs' },
};

export const GROUP_ORDER: CategoryGroup[] = ['business', 'landmark'];

/**
 * The 19 kinds of place NodeLink discovers, in the order they appear on the checklist and the pills.
 *
 * `offering` is what an onboarded NodeLink merchant in that category sells:
 *   PRODUCT   (emerald)  phones, restaurants, boutique, provisions, electronics, groceries, foodstuff
 *   SERVICE   (indigo)   beauty studios, barber shops, design & print, mobile vulcanizers: booked into a slot
 *   STAY      (indigo)   hotels & short-lets, bar/lounge tables
 *   LANDMARK  (slate)    gas stations, hospitals, schools, police, terminals, plazas: directions / rider pickup
 */
export const CATEGORIES: Category[] = [
  // ---- Business & Service Categories (Shop & Book)
  { id: 'beauty_studios', label: 'Beauty Studios / Salons', group: 'business', icon: 'sparkles-outline', color: '#e11d48', catalog: true, offering: 'SERVICE',
    keywords: ['beauty', 'salon', 'saloon', 'studio', 'hair', 'makeup', 'nails', 'braids', 'wig', 'spa', 'lash', 'glam', 'bridal'] },
  { id: 'barber_shop', label: 'Barber Shop', group: 'business', icon: 'cut-outline', color: '#475569', catalog: true, offering: 'SERVICE',
    keywords: ['barber', 'barbing', 'barbers', 'haircut', 'beard', 'shave', 'trim', 'grooming', 'fade'] },
  { id: 'phones_accessories', label: 'Phones & Accessories', group: 'business', icon: 'phone-portrait-outline', color: '#7c3aed', catalog: true, offering: 'PRODUCT',
    keywords: ['phone', 'phones', 'mobile', 'smartphone', 'accessories', 'charger', 'earbuds', 'airtime', 'gsm', 'iphone'] },
  { id: 'restaurants', label: 'Restaurants', group: 'business', icon: 'restaurant-outline', color: '#dc2626', catalog: true, offering: 'PRODUCT',
    keywords: ['restaurant', 'restaurants', 'food', 'eatery', 'buka', 'canteen', 'kitchen', 'meal', 'lunch', 'dinner', 'suya', 'shawarma', 'jollof'] },
  { id: 'boutique', label: 'Boutique', group: 'business', icon: 'shirt-outline', color: '#c026d3', catalog: true, offering: 'PRODUCT',
    keywords: ['boutique', 'fashion', 'clothes', 'clothing', 'wear', 'dress', 'ankara', 'shoes', 'bags', 'native'] },
  { id: 'design_print', label: 'Design & Print Shops', group: 'business', icon: 'print-outline', color: '#ea580c', catalog: true, offering: 'SERVICE',
    keywords: ['print', 'printing', 'design', 'graphics', 'banner', 'flyer', 'branding', 'logo', 'photocopy', 'cyber cafe', 'packaging'] },
  { id: 'provision_stores', label: 'Provision Stores', group: 'business', icon: 'basket-outline', color: '#0d9488', catalog: true, offering: 'PRODUCT',
    keywords: ['provision', 'provisions', 'supermarket', 'minimart', 'mini mart', 'convenience', 'mart', 'toiletries', 'drinks'] },
  { id: 'electronics', label: 'Electronics', group: 'business', icon: 'tv-outline', color: '#2563eb', catalog: true, offering: 'PRODUCT',
    keywords: ['electronics', 'electronic', 'electrical', 'gadget', 'gadgets', 'power', 'solar', 'inverter', 'battery', 'generator', 'appliance', 'tv'] },
  { id: 'bar_lounges', label: 'Bar / Lounges', group: 'business', icon: 'wine-outline', color: '#b45309', catalog: true, offering: 'STAY',
    keywords: ['bar', 'bars', 'lounge', 'pub', 'club', 'drinks', 'beer', 'grill', 'joint', 'nightlife', 'cocktail', 'table', 'vip', 'rooftop'] },
  { id: 'groceries_stores', label: 'Groceries Stores', group: 'business', icon: 'nutrition-outline', color: '#16a34a', catalog: true, offering: 'PRODUCT',
    keywords: ['grocery', 'groceries', 'grocer', 'fresh', 'market', 'vegetables', 'fruits', 'supermart', 'organic'] },
  { id: 'foodstuff_vendors', label: 'Foodstuff Vendors', group: 'business', icon: 'leaf-outline', color: '#65a30d', catalog: true, offering: 'PRODUCT',
    keywords: ['foodstuff', 'food stuff', 'grains', 'garri', 'beans', 'yam', 'palm oil', 'vendor', 'vendors', 'stall', 'rice', 'agro'] },

  // ---- Artisan Stores & Landmarks (Stays & Map POIs)
  { id: 'hotels', label: 'Hotels & Short-Lets', group: 'landmark', icon: 'bed-outline', color: '#4f46e5', catalog: true, offering: 'STAY',
    keywords: ['hotel', 'hotels', 'lodge', 'guest house', 'inn', 'suites', 'accommodation', 'rooms', 'shortlet', 'short let', 'stay', 'apartment'] },
  { id: 'vulcanizers', label: 'Vulcanizers & Auto Service', group: 'landmark', icon: 'disc-outline', color: '#0f766e', catalog: true, offering: 'SERVICE',
    keywords: ['vulcanizer', 'vulcaniser', 'volkanizer', 'vulcanizing', 'tyre', 'tire', 'tyres', 'puncture', 'wheel', 'alignment', 'mechanic', 'auto', 'mobile'] },
  { id: 'gas_stations', label: 'Gas Stations', group: 'landmark', icon: 'flame-outline', color: '#d97706', catalog: false, offering: 'LANDMARK',
    keywords: ['gas', 'petrol', 'fuel', 'filling station', 'diesel', 'gas station', 'cooking gas', 'depot', 'pms', 'lpg'] },
  { id: 'hospital', label: 'Hospital', group: 'landmark', icon: 'medkit-outline', color: '#e11d48', catalog: false, offering: 'LANDMARK',
    keywords: ['hospital', 'hospitals', 'clinic', 'medical', 'health', 'doctor', 'emergency', 'pharmacy', 'maternity'] },
  { id: 'school', label: 'School', group: 'landmark', icon: 'school-outline', color: '#0284c7', catalog: false, offering: 'LANDMARK',
    keywords: ['school', 'schools', 'college', 'nursery', 'primary', 'secondary', 'academy', 'university', 'campus'] },
  { id: 'police_station', label: 'Police Station', group: 'landmark', icon: 'shield-checkmark-outline', color: '#1e3a8a', catalog: false, offering: 'LANDMARK',
    keywords: ['police', 'station', 'divisional', 'security', 'cops', 'patrol', 'law enforcement'] },
  { id: 'transport_terminals', label: 'Transport Terminals', group: 'landmark', icon: 'bus-outline', color: '#0891b2', catalog: false, offering: 'LANDMARK',
    keywords: ['terminal', 'motor park', 'park', 'bus', 'taxi', 'transport', 'interstate', 'brt', 'shuttle', 'commuter', 'ferry'] },
  { id: 'plazas', label: 'Plazas', group: 'landmark', icon: 'business-outline', color: '#64748b', catalog: false, offering: 'LANDMARK',
    keywords: ['plaza', 'mall', 'shopping complex', 'complex', 'centre', 'center', 'arcade', 'parking'] },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
const FALLBACK: Category = CATEGORIES[0];

export const getCategory = (id: string): Category => BY_ID.get(id) ?? FALLBACK;
export const isCategoryId = (id: string) => BY_ID.has(id);
export const categoriesByGroup = (g: CategoryGroup) => CATEGORIES.filter((c) => c.group === g);

/** One-word label used on Tier 2 pins ("Gas", "Hospital", "Vulcanizers"). */
export const shortLabel = (c: Category) => c.label.split(/[\s/&]/)[0];

/** Everything is selected by default, so a first-time user sees a full map and removes what they don't want. */
export const ALL_CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const DEFAULT_PREF_IDS = ALL_CATEGORY_IDS;
