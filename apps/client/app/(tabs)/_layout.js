import { useEffect } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { requestAppPermissions } from '../../lib/permissions';
import { initPush } from '../../lib/push';
import { QrPassHost } from '../../src/components/QrPassModal';
import { AppProvider } from '../../src/state/AppProvider';
import { ensureLocationPermission, startLocation } from '../../src/state/locationStore';
import { usePreferences } from '../../src/state/preferences';
import { colors } from '../../src/theme';

const tabIcon = (on, off) =>
  function TabIcon({ focused, color, size }) {
    return <Ionicons name={focused ? on : off} size={size} color={color} />;
  };

// The signed-in, unified app. AppProvider (cart, orders, profile) lives here so
// it only exists after auth. Auth + policy gating stays in app/index.js and
// app/(auth)/*, which route here via lib/homeRoute.js.
export default function TabsLayout() {
  const prefs = usePreferences();

  // The legacy Home (app/(main)/index.js) asked for permissions and registered the push token on
  // mount. The unified home bypasses that screen, so it happens here. Location goes first and is
  // shared with the Explore screen, so the system dialog only ever appears once.
  useEffect(() => {
    ensureLocationPermission()
      .then(() => startLocation())
      .then(() => requestAppPermissions())
      .then(() => initPush())
      .catch(() => undefined);
  }, []);

  // Wait until the saved choice has been read, then send first-time users to the interests screen.
  if (!prefs.loaded) return null;
  if (!prefs.completed) return <Redirect href="/interests" />;

  return (
    <AppProvider>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.emeraldDark,
          tabBarInactiveTintColor: colors.slate400,
          tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        }}
      >
        <Tabs.Screen name="explore" options={{ title: 'Explore', tabBarIcon: tabIcon('compass', 'compass-outline') }} />
        <Tabs.Screen name="orders" options={{ title: 'Orders', tabBarIcon: tabIcon('navigate', 'navigate-outline') }} />
        <Tabs.Screen name="my-business" options={{ title: 'My Business', tabBarIcon: tabIcon('storefront', 'storefront-outline') }} />
        <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: tabIcon('person', 'person-outline') }} />
      </Tabs>
      <QrPassHost />
    </AppProvider>
  );
}
