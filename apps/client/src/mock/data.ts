import type { MerchantDashboard, Order, UserProfile } from '../domain/types';

// Places, merchants and catalogs now come from ./generator (around the user's GPS position).
// This file keeps the account-level sample data.

export const mockProfile: UserProfile = {
  id: 'u-1',
  fullName: 'Chinedu Okafor',
  initials: 'CO',
  area: 'Your area',
  walletBalance: 145000,
  defaultAddress: 'House 14, 3rd Avenue, Gwarinpa Estate, Abuja',
  shortAddress: '3rd Ave, Gwarinpa',
  isMerchantTier: true,
};

/** The demo merchant behind the My Business tab. The generator always places it near the user ("m-banex"). */
export const MY_MERCHANT_ID = 'm-banex';

export const mockOrders: Order[] = [
  {
    id: 'NL-9104', type: 'STORE_ORDER', status: 'RIDER_DISPATCHED',
    title: 'Banex Power & Gadgets (1 item)', subtitle: 'Oraimo 20,000mAh Fast Power Bank',
    amount: 22700, timeLabel: '14 mins ago', merchantId: MY_MERCHANT_ID,
    buyerName: 'Musa Ibrahim', dropoff: 'House 14, 3rd Avenue, Gwarinpa Estate',
    rider: { name: 'Musa Ibrahim', plate: 'ABJ-492-QA', etaLabel: '12 mins away', progress: 65 },
  },
];

export const mockMerchantBase: Omit<MerchantDashboard, 'orders'> = {
  merchantId: MY_MERCHANT_ID,
  merchantName: 'Banex Power & Gadgets',
  area: 'Your area',
  tier1Indexed: true,
  aiViews: 42,
  aiMatches: 128,
  cartAdds: 19,
  aiGmv: 342000,
};

export const mockRiders = [
  { name: 'Emeka Nwosu', plate: 'ABJ-308-LM' },
  { name: 'Sadiq Bello', plate: 'ABJ-719-KY' },
  { name: 'Musa Ibrahim', plate: 'ABJ-492-QA' },
];
