// Where a signed-in customer lands.
//   EXPO_PUBLIC_UNIFIED_HOME=true  -> the new four-tab app (app/(tabs))
//   unset / anything else          -> the legacy home (app/(main)/index.js)
// EXPO_PUBLIC_* values are inlined at bundle time: after changing .env,
// restart Metro with `npx expo start -c`.
export const UNIFIED_HOME = process.env.EXPO_PUBLIC_UNIFIED_HOME === 'true';
export const HOME_ROUTE = UNIFIED_HOME ? '/(tabs)/explore' : '/(main)';
