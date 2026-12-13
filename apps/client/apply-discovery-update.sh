#!/usr/bin/env bash
# Run from apps/client after unzipping this update over it:   bash apply-discovery-update.sh
# Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")"

echo "1) Removing files this update replaces"
for f in src/components/MapStub.tsx src/components/MapSurface.tsx src/components/CategoryChips.tsx; do
  if [ -f "$f" ]; then rm "$f"; echo "  removed $f"; fi
done

echo "2) Checking what the update relies on (all already used by the old app)"
for f in lib/useMarkerRedraw.js lib/permissions.js lib/push.js lib/supabaseClient.js; do
  [ -f "$f" ] || echo "  WARNING: $f not found"
done
for pkg in react-native-maps expo-location expo-secure-store; do
  grep -q "\"$pkg\"" package.json || echo "  WARNING: $pkg is not in package.json"
done

echo "3) Leftovers from earlier rounds that are no longer used (safe to delete from .env if present):"
echo "     EXPO_PUBLIC_REAL_MAP, EXPO_PUBLIC_DEMO_CENTER"
echo "   Still used (optional): EXPO_PUBLIC_DEMO_SELLER_PHONE=<your number, international digits>"

echo "Done. Now: npx expo start --dev-client -c   (then fully close and reopen the dev app)"
