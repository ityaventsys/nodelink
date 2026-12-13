import type { NodeLinkApi } from './api';
import { mockApi } from './mockApi';

/**
 * Set EXPO_PUBLIC_USE_MOCKS=false once a Supabase-backed implementation exists.
 * Until then the app always runs on mock data.
 */
const USE_MOCKS = process.env.EXPO_PUBLIC_USE_MOCKS !== 'false';

function resolveApi(): NodeLinkApi {
  if (USE_MOCKS) return mockApi;
  throw new Error('Supabase API not implemented yet. Set EXPO_PUBLIC_USE_MOCKS=true.');
}

export const api: NodeLinkApi = resolveApi();
export type { NodeLinkApi } from './api';
