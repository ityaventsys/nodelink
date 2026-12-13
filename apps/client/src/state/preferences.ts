import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { DEFAULT_PREF_IDS, isCategoryId } from '../mock/categories';

/**
 * What the user wants NodeLink to discover around them. Saved on the device per signed-in user
 * (expo-secure-store, already in the app, so no new native module). Moves to the user's profile
 * row in the Supabase phase.
 */

export interface PrefsState {
  loaded: boolean;
  /** false until the user has gone through (or skipped) the interests screen once. */
  completed: boolean;
  categoryIds: string[];
  key: string | null;
}

let state: PrefsState = { loaded: false, completed: false, categoryIds: [], key: null };
const listeners = new Set<() => void>();

function set(patch: Partial<PrefsState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getState = () => state;

async function storageKey(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    return `nodelink.prefs.v1.${data.session?.user?.id ?? 'anon'}`;
  } catch {
    return 'nodelink.prefs.v1.anon';
  }
}

let loading: Promise<void> | null = null;

/** Reads the saved choice for the current user. Reloads if a different user signed in. */
export function loadPreferences(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      const key = await storageKey();
      if (state.loaded && state.key === key) return;
      try {
        const raw = await SecureStore.getItemAsync(key);
        const saved = raw ? (JSON.parse(raw) as { completed?: boolean; categoryIds?: string[] }) : null;
        const ids = (saved?.categoryIds ?? []).filter(isCategoryId);
        set({ loaded: true, key, completed: !!saved?.completed && ids.length > 0, categoryIds: ids });
      } catch {
        set({ loaded: true, key, completed: false, categoryIds: [] });
      }
    })().finally(() => {
      loading = null;
    });
  }
  return loading;
}

export async function savePreferences(categoryIds: string[]) {
  const ids = categoryIds.filter(isCategoryId);
  const key = state.key ?? (await storageKey());
  set({ loaded: true, key, completed: true, categoryIds: ids });
  try {
    await SecureStore.setItemAsync(key, JSON.stringify({ v: 1, completed: true, categoryIds: ids }));
  } catch {
    // Not saving is not fatal: the choice still applies for this session.
  }
}

export const skipPreferences = () => savePreferences(DEFAULT_PREF_IDS);

/** For testing the first-time flow again. */
export async function resetPreferences() {
  const key = state.key ?? (await storageKey());
  set({ completed: false, categoryIds: [] });
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
}

export function usePreferences(): PrefsState {
  const s = useSyncExternalStore(subscribe, getState, getState);
  useEffect(() => {
    loadPreferences().catch(() => undefined);
  }, []);
  return s;
}
