import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { useMemo, useSyncExternalStore } from 'react';
import type { LatLng } from '../domain/types';
import { haversineKm } from '../lib/geo';

/**
 * Where the user is, shared by every screen (Explore, the AI Co-Pilot and the mock API).
 *
 * Two sources:
 *  - 'device'  the phone's real GPS (default)
 *  - a preset  a mock location chosen in "Select GPS or Mock Location", for testing from anywhere
 * With no GPS yet (or permission off) the device source falls back to the first preset so the
 * screen is never empty.
 */

export interface LocationPreset {
  key: string;
  name: string;
  coords: LatLng;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  { key: 'lekki1', name: 'Lekki Phase I', coords: { latitude: 6.4474, longitude: 3.4723 } },
  { key: 'vi', name: 'Victoria Island', coords: { latitude: 6.4281, longitude: 3.4219 } },
  { key: 'ikeja', name: 'Ikeja GRA', coords: { latitude: 6.5833, longitude: 3.35 } },
  { key: 'wuse2', name: 'Wuse II, Abuja', coords: { latitude: 9.0765, longitude: 7.4757 } },
];
const FALLBACK = LOCATION_PRESETS[0];

export type LocationStatus = 'loading' | 'granted' | 'denied' | 'unavailable';

interface RawState {
  source: 'device' | string;
  status: LocationStatus;
  deviceCoords: LatLng | null;
  accuracy: number | null;
  deviceArea: string | null;
  blocked: boolean;
}

/** What screens read: the effective position plus labels, already worked out. */
export interface LocationView {
  source: 'device' | string;
  status: LocationStatus;
  /** The position everything is searched around (device GPS, a mock preset, or the fallback). */
  coords: LatLng;
  /** The real device position, if known. */
  deviceCoords: LatLng | null;
  accuracy: number | null;
  areaName: string;
  /** true when coords are a stand-in (no GPS), not the user. */
  isFallback: boolean;
  /** true when a mock preset is selected. */
  isMock: boolean;
  /** "GPS Live", "Mock GPS", "Locating…" … for the status chip. */
  gpsLabel: string;
  blocked: boolean;
}

let raw: RawState = { source: 'device', status: 'loading', deviceCoords: null, accuracy: null, deviceArea: null, blocked: false };

function derive(r: RawState): LocationView {
  const preset = LOCATION_PRESETS.find((p) => p.key === r.source);
  if (preset) {
    return { source: r.source, status: r.status, coords: preset.coords, deviceCoords: r.deviceCoords, accuracy: null, areaName: preset.name, isFallback: false, isMock: true, gpsLabel: 'Mock GPS', blocked: r.blocked };
  }
  if (r.deviceCoords) {
    return { source: 'device', status: r.status, coords: r.deviceCoords, deviceCoords: r.deviceCoords, accuracy: r.accuracy, areaName: r.deviceArea ?? 'Your location', isFallback: false, isMock: false, gpsLabel: 'GPS Live', blocked: r.blocked };
  }
  const label = r.status === 'loading' ? 'Locating…' : r.status === 'denied' ? 'GPS off · sample area' : 'No GPS fix · sample area';
  return { source: 'device', status: r.status, coords: FALLBACK.coords, deviceCoords: null, accuracy: null, areaName: FALLBACK.name, isFallback: true, isMock: false, gpsLabel: label, blocked: r.blocked };
}

let view = derive(raw);
const listeners = new Set<() => void>();

function set(patch: Partial<RawState>) {
  raw = { ...raw, ...patch };
  view = derive(raw);
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const getLocationState = () => view;
export const getUserCenter = (): LatLng => view.coords;

export function useUserLocation(): LocationView {
  return useSyncExternalStore(subscribe, getLocationState, getLocationState);
}

/** Convenience for components that only need the search centre and a few labels. */
export function useUserCenter() {
  const v = useUserLocation();
  return useMemo(
    () => ({
      center: v.coords,
      areaName: v.areaName,
      status: v.status,
      isFallback: v.isFallback,
      isMock: v.isMock,
      gpsLabel: v.gpsLabel,
      blocked: v.blocked,
      source: v.source,
    }),
    [v],
  );
}

// ---------------------------------------------------------------- permission (asked once, shared)

let permissionPromise: Promise<boolean> | null = null;

/** One shared prompt. Call it from anywhere; the system dialog only ever appears once at a time. */
export function ensureLocationPermission(): Promise<boolean> {
  if (!permissionPromise) {
    permissionPromise = (async () => {
      try {
        let p = await Location.getForegroundPermissionsAsync();
        if (!p.granted && p.canAskAgain) p = await Location.requestForegroundPermissionsAsync();
        set({ blocked: !p.granted && !p.canAskAgain });
        return p.granted;
      } catch {
        return false;
      }
    })();
  }
  return permissionPromise;
}

// ---------------------------------------------------------------- device tracking

let started = false;
let watcher: Location.LocationSubscription | null = null;
let lastGeocoded: LatLng | null = null;

async function nameArea(c: LatLng) {
  if (lastGeocoded && haversineKm(lastGeocoded, c) < 0.5) return;
  lastGeocoded = c;
  try {
    const [r] = await Location.reverseGeocodeAsync(c);
    const name = r?.district || r?.subregion || r?.city || r?.region || null;
    if (name) set({ deviceArea: name });
  } catch {
    // Reverse geocoding is a nicety; the screen works without a name.
  }
}

function apply(pos: Location.LocationObject) {
  const c: LatLng = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  set({ status: 'granted', deviceCoords: c, accuracy: pos.coords.accuracy ?? null });
  nameArea(c);
}

/** Start following the device position. Safe to call repeatedly. */
export async function startLocation() {
  if (started) return;
  started = true;
  const ok = await ensureLocationPermission();
  if (!ok) {
    set({ status: 'denied' });
    started = false; // allow a retry after the user fixes the permission
    return;
  }
  try {
    const last = await Location.getLastKnownPositionAsync();
    if (last) apply(last);
    apply(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    watcher = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, distanceInterval: 40, timeInterval: 8000 }, apply);
  } catch {
    if (!raw.deviceCoords) set({ status: 'unavailable' });
    started = false;
  }
}

export function stopLocation() {
  watcher?.remove();
  watcher = null;
  started = false;
}

/** "Turn on location": asks again if the system still lets us, otherwise opens the app's settings. */
export async function retryLocation() {
  if (raw.blocked) {
    Linking.openSettings().catch(() => undefined);
    return;
  }
  permissionPromise = null;
  set({ status: 'loading' });
  await startLocation();
}

/** "Use Current Device GPS" (or a preset key for a mock location). */
export async function setLocationSource(source: 'device' | string) {
  set({ source });
  if (source === 'device') await retryLocation();
}
