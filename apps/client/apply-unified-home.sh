#!/usr/bin/env bash
# Run from apps/client after unzipping the integration files over it.
#   bash apply-unified-home.sh
# Safe to re-run.
set -euo pipefail
cd "$(dirname "$0")"

say() { printf '  %s\n' "$*"; }

echo "1) Removing stray stub copies (only if identical to src/)"
for f in CartConflictOverlay CheckoutSheet CoPilotSheet MapStub ParcelSheet PlacePickupSheet ui; do
  if [ -f "components/$f.tsx" ] && [ -f "src/components/$f.tsx" ] && cmp -s "components/$f.tsx" "src/components/$f.tsx"; then
    rm "components/$f.tsx"; say "removed components/$f.tsx"
  elif [ -f "components/$f.tsx" ]; then
    say "KEPT components/$f.tsx (differs from src/components/$f.tsx, check manually)"
  fi
done
if [ -f theme.ts ] && [ -f src/theme.ts ] && cmp -s theme.ts src/theme.ts; then rm theme.ts; say "removed theme.ts"; fi
if [ -f src/navigation/MainTabs.tsx ]; then rm src/navigation/MainTabs.tsx; rmdir src/navigation 2>/dev/null || true; say "removed src/navigation/MainTabs.tsx (replaced by app/(tabs))"; fi

echo "2) Pointing post-auth navigation at HOME_ROUTE"
if ! grep -q "homeRoute" lib/policyGate.js; then
  sed -i "s#^import { supabase } from './supabaseClient';#&\nimport { HOME_ROUTE } from './homeRoute';#" lib/policyGate.js
  sed -i "s#return accepted ? '/(main)' : '/(auth)/policy';#return accepted ? HOME_ROUTE : '/(auth)/policy';#" lib/policyGate.js
  say "patched lib/policyGate.js"
else say "lib/policyGate.js already patched"; fi

POLICY="app/(auth)/policy.js"
if ! grep -q "homeRoute" "$POLICY"; then
  sed -i "s#^import { acceptPolicy } from '../../lib/policyGate';#&\nimport { HOME_ROUTE } from '../../lib/homeRoute';#" "$POLICY"
  sed -i "s#router.replace('/(main)');#router.replace(HOME_ROUTE);#" "$POLICY"
  say "patched $POLICY"
else say "$POLICY already patched"; fi

echo "3) Env flags"
if ! grep -q "EXPO_PUBLIC_UNIFIED_HOME" .env.example 2>/dev/null; then
  printf '\n# New four-tab app (Explore / Orders / My Business / Account). Unset = legacy home.\nEXPO_PUBLIC_UNIFIED_HOME=false\n# Run the new screens on mock data (no Supabase). Default true until supabaseApi exists.\nEXPO_PUBLIC_USE_MOCKS=true\n' >> .env.example
  say "added flags to .env.example"
fi
if [ -f .env ] && ! grep -q "EXPO_PUBLIC_UNIFIED_HOME" .env; then
  say "ADD THIS to your .env yourself:  EXPO_PUBLIC_UNIFIED_HOME=true"
fi

echo "Done. Next: npx expo start -c"
