import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Keyboard,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookingSheet } from '../components/BookingSheet';
import { CartConflictOverlay } from '../components/CartConflictOverlay';
import { CheckoutSheet } from '../components/CheckoutSheet';
import { CoPilotSheet } from '../components/CoPilotSheet';
import { GoogleMapView, type MapHandle, type MapPin } from '../components/GoogleMapView';
import { LocationPickerSheet } from '../components/LocationPickerSheet';
import { MapLegendModal } from '../components/MapLegendModal';
import { ParcelSheet } from '../components/ParcelSheet';
import { PlacePickupSheet } from '../components/PlacePickupSheet';
import { ProductDetailModal } from '../components/ProductDetailModal';
import { RadarPulseOverlay } from '../components/RadarPulseOverlay';
import { StorefrontModal, type StorefrontData } from '../components/StorefrontModal';
import { Button, formatNaira, type IconName } from '../components/ui';
import { nextSlotLabel, supportsHome, takenSlotKeys } from '../domain/booking';
import { openStatus } from '../domain/hours';
import type { Booking, LatLng, NearbyData, Place, Product, ServiceOffering } from '../domain/types';
import { openDirections } from '../lib/directions';
import { formatKm, haversineKm } from '../lib/geo';
import { CATEGORIES, getCategory, shortLabel } from '../mock/categories';
import { searchNearby } from '../search/engine';
import { api } from '../services';
import { useApp } from '../state/AppProvider';
import { retryLocation, setLocationSource, startLocation, useUserLocation } from '../state/locationStore';
import { usePreferences } from '../state/preferences';
import { useAddToCart } from '../state/useAddToCart';
import { colors, radius } from '../theme';

const RADIUS_KM = 3;
const MAX_PINS = 60;
const PAGE = 15;
const CARD_W = 270;
const CARD_GAP = 10;
const COLLAPSED_BASE = 76; // handle + title row
const CART_PILL_SPACE = 66;
const BG = '#F8FAFC';

interface Row {
  place: Place;
  /** Retail items (cheapest first, or best match first while searching). */
  products: Product[];
  /** Bookable services and stays (cheapest first, or best match first while searching). */
  services: ServiceOffering[];
}

/** 1A = product storefront (emerald), 1B = service or stay (indigo), 2 = landmark / listing (slate). */
type Tier = '1A' | '1B' | '2';
type Offer = 'ALL' | 'SERVICE' | 'PRODUCT' | 'STAY';

const OFFER_TABS: { key: Offer; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'SERVICE', label: 'Services (Book)' },
  { key: 'PRODUCT', label: 'Products (Buy)' },
  { key: 'STAY', label: 'Stays & Lounges' },
];

const catOf = (id: string) => getCategory(id);

function tierOf(r: Row): Tier {
  const { place } = r;
  if (place.source !== 'nodelink') return '2';
  if ((place.kind === 'SERVICE' || place.kind === 'STAY') && r.services.length > 0) return '1B';
  if (r.products.length > 0) return '1A';
  return '2';
}

const bookLabel = (sv: ServiceOffering) => (sv.kind === 'STAY' ? 'Reserve Stay' : 'Book Slot');
const pinLabel = (sv: ServiceOffering) => `${sv.kind === 'STAY' ? 'Stay' : 'Book'} • ${formatNaira(sv.price)}`;

export default function ExploreScreen({
  onGoToOrders,
  onEditInterests,
  onSendParcel,
}: {
  onGoToOrders?: () => void;
  /** Opens the Preferences checklist. */
  onEditInterests?: () => void;
  /** When provided, "Send Package" calls this (e.g. the live parcel flow) instead of the stub ParcelSheet. */
  onSendParcel?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { cart, cartTotals, bookings, setOrdersSegment, dataVersion, focusPlaceId, clearFocus } = useApp();
  const addToCart = useAddToCart();
  const loc = useUserLocation();
  const prefs = usePreferences();

  // ---- UI state ----
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotQuery, setCopilotQuery] = useState('');
  const [parcelOpen, setParcelOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [pickupPlace, setPickupPlace] = useState<Place | null>(null);
  const [detail, setDetail] = useState<Product | null>(null);
  const [peekId, setPeekId] = useState<string | null>(null);
  const [peekH, setPeekH] = useState(190);
  const [split, setSplit] = useState<Product[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pill, setPill] = useState<string | null>(null); // null = All
  const [offer, setOffer] = useState<Offer>('ALL');
  const [bookingOffering, setBookingOffering] = useState<ServiceOffering | null>(null);
  const [storefront, setStorefront] = useState<StorefrontData | null>(null);
  const [listLimit, setListLimit] = useState(PAGE);
  const [scanning, setScanning] = useState(true);
  const carouselRef = useRef<ScrollView>(null);
  const mapRef = useRef<MapHandle>(null);

  // ---- search: filters the pins and the list live, in place ----
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const [search, setSearch] = useState('');
  const q = search.trim();

  // ---- clock: keeps "Open · Closes 9 PM" live ----
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    startLocation().catch(() => undefined);
  }, []);

  // ---- nearby data: refetched when the position moves about 150 m (or a mock location is picked) ----
  const center = loc.coords;
  const [nearby, setNearby] = useState<NearbyData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const fetchedFor = useRef<LatLng | null>(null);

  const load = useCallback((c: LatLng) => {
    fetchedFor.current = c;
    setLoadError(null);
    setScanning(true);
    api
      .getNearby({ center: c, radiusKm: RADIUS_KM })
      .then((d) => {
        if (fetchedFor.current === c) setNearby(d);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Failed to load nearby places'))
      .finally(() => setTimeout(() => setScanning(false), 1100)); // let the radar pulse be seen
  }, []);

  useEffect(() => {
    const last = fetchedFor.current;
    if (!last || haversineKm(last, center) >= 0.15) load(center);
  }, [center, load]);

  // ---- preferences decide what is shown ----
  const prefIds = prefs.categoryIds;
  const prefCats = useMemo(() => CATEGORIES.filter((c) => prefIds.includes(c.id)), [prefIds]);
  useEffect(() => {
    if (pill && !prefIds.includes(pill)) setPill(null);
  }, [prefIds, pill]);
  useEffect(() => setListLimit(PAGE), [pill, prefIds, q, offer]);

  const productsByPlace = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of nearby?.products ?? []) {
      const l = m.get(p.placeId);
      if (l) l.push(p);
      else m.set(p.placeId, [p]);
    }
    for (const l of m.values()) l.sort((a, b) => a.price - b.price);
    return m;
  }, [nearby]);

  const servicesByPlace = useMemo(() => {
    const m = new Map<string, ServiceOffering[]>();
    for (const sv of nearby?.services ?? []) {
      const l = m.get(sv.placeId);
      if (l) l.push(sv);
      else m.set(sv.placeId, [sv]);
    }
    for (const l of m.values()) l.sort((a, b) => a.price - b.price);
    return m;
  }, [nearby]);

  const scoped = useMemo(() => {
    if (!nearby) return null;
    const allow = new Set(pill ? [pill] : prefIds.length ? prefIds : CATEGORIES.map((c) => c.id));
    // The Services / Products / Stays tabs only show onboarded NodeLink merchants of that kind.
    const places = nearby.places.filter((p) => allow.has(p.categoryId) && (offer === 'ALL' || (p.source === 'nodelink' && p.kind === offer)));
    const ids = new Set(places.map((p) => p.id));
    return {
      places,
      products: nearby.products.filter((p) => ids.has(p.placeId)),
      services: nearby.services.filter((x) => ids.has(x.placeId)),
    };
  }, [nearby, pill, prefIds, offer]);

  const searchOut = useMemo(() => (scoped && q ? searchNearby(scoped, q, now, 80) : null), [scoped, q, now]);

  const rows = useMemo<Row[]>(() => {
    if (!scoped) return [];
    if (searchOut) {
      return searchOut.places.map((h) => ({
        place: h.place,
        products: h.products.length ? h.products : productsByPlace.get(h.place.id) ?? [],
        services: h.services.length ? h.services : servicesByPlace.get(h.place.id) ?? [],
      }));
    }
    return scoped.places.map((pl) => ({ place: pl, products: productsByPlace.get(pl.id) ?? [], services: servicesByPlace.get(pl.id) ?? [] }));
  }, [scoped, searchOut, productsByPlace, servicesByPlace]);

  // ---- draggable sheet ----
  const [H, setH] = useState(0);
  const [headerH, setHeaderH] = useState(150);
  const [snap, setSnapState] = useState(1); // 0 collapsed, 1 half, 2 expanded
  const sheetH = useRef(new Animated.Value(300)).current;
  const curH = useRef(300);
  const snapRef = useRef(1);
  const dragStart = useRef(0);
  const snapsRef = useRef<number[]>([COLLAPSED_BASE, 300, 560]);
  const placed = useRef(false);

  const availH = Math.max(0, H - headerH);
  const snaps = useMemo(() => {
    if (!availH) return [COLLAPSED_BASE, 300, 560];
    const collapsed = COLLAPSED_BASE + (cart ? CART_PILL_SPACE : 0);
    return [collapsed, Math.round(availH * 0.56), Math.max(Math.round(availH * 0.92), collapsed + 120)];
  }, [availH, cart]);
  snapsRef.current = snaps;

  useEffect(() => {
    const id = sheetH.addListener(({ value }) => {
      curH.current = value;
    });
    return () => sheetH.removeListener(id);
  }, [sheetH]);

  const animateTo = useRef((idx: number) => {
    snapRef.current = idx;
    setSnapState(idx);
    Animated.spring(sheetH, { toValue: snapsRef.current[idx], useNativeDriver: false, bounciness: 4 }).start();
  }).current;

  const nearestIndex = useRef((v: number) => {
    const s = snapsRef.current;
    let best = 0;
    for (let i = 1; i < s.length; i++) if (Math.abs(s[i] - v) < Math.abs(s[best] - v)) best = i;
    return best;
  }).current;

  useEffect(() => {
    if (!availH) return;
    if (!placed.current) {
      placed.current = true;
      sheetH.setValue(snaps[1]);
      return;
    }
    Animated.spring(sheetH, { toValue: snaps[snapRef.current], useNativeDriver: false, bounciness: 0 }).start();
  }, [snaps, availH, sheetH]);

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
      onPanResponderGrant: () => {
        sheetH.stopAnimation();
        dragStart.current = curH.current;
      },
      onPanResponderMove: (_, g) => {
        const s = snapsRef.current;
        sheetH.setValue(Math.min(s[s.length - 1], Math.max(s[0], dragStart.current - g.dy)));
      },
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dy) < 6 && Math.abs(g.dx) < 6) {
          animateTo(nearestIndex(curH.current) === 0 ? 1 : 0);
          return;
        }
        animateTo(nearestIndex(curH.current - g.vy * 160));
      },
      onPanResponderTerminate: () => animateTo(nearestIndex(curH.current)),
    }),
  ).current;

  // ---- actions ----
  const openCopilot = (text: string) => {
    Keyboard.dismiss();
    setCopilotQuery(text);
    setCopilotOpen(true);
  };

  const openDetail = (p: Product) => {
    Keyboard.dismiss();
    setDetail(p);
  };

  const selectPill = (id: string | null) => {
    setPill(id);
    setPeekId(null);
  };

  const focusPlace = (pl: Place) => {
    Keyboard.dismiss();
    setPeekId(pl.id);
    if (snapRef.current === 2) animateTo(1);
    mapRef.current?.focus(pl.coordinate);
  };

  const enterSplit = (products: Product[]) => {
    setSplit(products);
    setActiveId(products[0]?.id ?? null);
    setPeekId(null);
    animateTo(1);
    // Wait for the sheet to settle so the map's bottom padding is right, then frame the picks.
    setTimeout(() => mapRef.current?.fit(products.map((p) => p.coordinate)), 350);
  };

  const sendPackage = () => (onSendParcel ? onSendParcel() : setParcelOpen(true));

  // Slots this customer already holds, so cards and the booking sheet agree on what is free.
  const taken = useMemo(() => takenSlotKeys(bookings), [bookings]);

  const openBooking = (o: ServiceOffering) => {
    Keyboard.dismiss();
    setStorefront(null);
    setPeekId(null);
    // Let any sheet that is closing finish first; two modals at once misbehave on iOS.
    setTimeout(() => setBookingOffering(o), 260);
  };

  const openStorefront = (r: Row) => {
    Keyboard.dismiss();
    setStorefront({ place: r.place, products: productsByPlace.get(r.place.id) ?? [], services: servicesByPlace.get(r.place.id) ?? [] });
  };

  // Deliveries land on the Deliveries list; bookings set their own segment and open the QR pass.
  const goDeliveries = () => {
    setOrdersSegment('DELIVERIES');
    onGoToOrders?.();
  };
  const onBooked = (_b: Booking) => {
    setBookingOffering(null);
    onGoToOrders?.();
  };

  const onGps = async () => {
    setPeekId(null);
    if (loc.source !== 'device') {
      await setLocationSource('device'); // leaves a mock location and flies to the real GPS position
      return;
    }
    if (loc.deviceCoords) {
      mapRef.current?.recenter(loc.deviceCoords);
      return;
    }
    if (loc.status === 'loading') {
      Alert.alert('Finding you…', 'Still waiting for a GPS fix. Try again in a moment.');
    } else {
      Alert.alert('Location is off', 'Turn on location to use your real GPS position.', [
        { text: 'Not now', style: 'cancel' },
        { text: loc.blocked ? 'Open settings' : 'Turn on', onPress: () => retryLocation() },
      ]);
    }
  };

  // ---- pins ----
  const peekRow = useMemo(() => {
    if (split || !peekId || !nearby) return null;
    const place = nearby.places.find((p) => p.id === peekId);
    return place ? ({ place, products: productsByPlace.get(place.id) ?? [], services: servicesByPlace.get(place.id) ?? [] } as Row) : null;
  }, [split, peekId, nearby, productsByPlace, servicesByPlace]);

  const pins = useMemo<MapPin[]>(() => {
    if (split) {
      return split.map((p, i) => ({
        id: p.id, tier: '1A', label: formatNaira(p.price), title: p.merchantName, coordinate: p.coordinate, number: i + 1, highlighted: p.id === activeId,
      }));
    }
    const make = (r: Row): MapPin => {
      const tier = tierOf(r);
      return {
        id: r.place.id,
        tier,
        label: tier === '1A' ? formatNaira(r.products[0].price) : tier === '1B' ? pinLabel(r.services[0]) : shortLabel(catOf(r.place.categoryId)),
        title: r.place.name,
        coordinate: r.place.coordinate,
        highlighted: r.place.id === peekId,
      };
    };
    const list = rows.slice(0, MAX_PINS).map(make);
    // The open card's place always has a pin, even if a filter would otherwise hide it.
    if (peekRow && !list.some((x) => x.id === peekRow.place.id)) list.push(make(peekRow));
    return list;
  }, [split, activeId, rows, peekId, peekRow]);

  // A listing was just published from My Business: reload, then centre on it.
  useEffect(() => {
    if (dataVersion === 0) return;
    fetchedFor.current = null;
    load(center);
  }, [dataVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusPlaceId || !nearby) return;
    const pl = nearby.places.find((x) => x.id === focusPlaceId);
    if (!pl) return; // wait for the reload that includes it
    setOffer('ALL');
    setPill(null);
    setSearch('');
    clearFocus();
    focusPlace(pl);
  }, [focusPlaceId, nearby]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPressPin = (pin: MapPin) => {
    Keyboard.dismiss();
    mapRef.current?.focus(pin.coordinate);
    if (split) {
      const idx = split.findIndex((p) => p.id === pin.id);
      if (idx >= 0) {
        setActiveId(pin.id);
        carouselRef.current?.scrollTo({ x: idx * (CARD_W + CARD_GAP), animated: true });
      }
      return;
    }
    setPeekId(pin.id);
  };

  const onCarouselSettled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!split) return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_W + CARD_GAP));
    const p = split[Math.min(Math.max(idx, 0), split.length - 1)];
    if (p) {
      setActiveId(p.id);
      mapRef.current?.focus(p.coordinate);
    }
  };

  const peekShown = snap < 2 && !!peekRow;
  const peekBottom = useMemo(() => Animated.add(sheetH, new Animated.Value(10)), [sheetH]);
  const gpsBottom = useMemo(() => Animated.add(sheetH, new Animated.Value(peekShown ? peekH + 22 : 10)), [sheetH, peekShown, peekH]);
  const hub = nearby?.hubs[0];
  const radarH = Math.max(140, availH - snaps[snap]);
  const dot = loc.isMock ? colors.amber : loc.deviceCoords ? colors.emerald : colors.slate400;

  return (
    <View style={styles.root} onLayout={(e: LayoutChangeEvent) => setH(e.nativeEvent.layout.height)}>
      {/* MAP: the real Google map, centred on you (or the chosen mock location), below the header */}
      <View style={[styles.mapArea, { top: headerH }]}>
        <GoogleMapView
          ref={mapRef}
          pins={pins}
          hub={hub ? { label: hub.label, coordinate: hub.coordinate } : undefined}
          center={center}
          centerKey={`${loc.source}:${loc.deviceCoords ? 'fix' : 'none'}`}
          userLocationEnabled={loc.source === 'device' && !!loc.deviceCoords}
          youMarker={loc.isMock || loc.isFallback ? loc.coords : undefined}
          onPressPin={onPressPin}
          onMapPress={() => {
            Keyboard.dismiss();
            setPeekId(null); // tapping empty map dismisses the selected place
          }}
          bottomPadding={snaps[snap]}
        />
        {/* Scanning pulse: its own overlay so the pins stay plain static views (60 FPS) */}
        <View pointerEvents="none" style={[styles.radarWrap, { height: radarH }]}>
          <RadarPulseOverlay active={scanning} size={200} />
        </View>
      </View>

      {/* HEADER: location, preferences, search and pills (solid, above the map) */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
        <View style={styles.toolbar}>
          <Pressable onPress={() => setLocOpen(true)} style={styles.locPill} accessibilityRole="button" accessibilityLabel={`Location: ${loc.areaName}. Change`}>
            <Ionicons name="navigate" size={15} color={colors.emerald} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.locName} numberOfLines={1}>{loc.areaName}</Text>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, { backgroundColor: dot }]} />
                <Text style={styles.statusText} numberOfLines={1}>{loc.gpsLabel}</Text>
              </View>
            </View>
            <Ionicons name="chevron-down" size={13} color={colors.slate400} />
          </Pressable>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable onPress={() => onEditInterests?.()} style={styles.prefsPill} accessibilityRole="button" accessibilityLabel="Edit preferences">
              <Ionicons name="options-outline" size={14} color={colors.emeraldDark} />
              <Text style={styles.prefsText}>Preferences ({prefIds.length})</Text>
            </Pressable>
            <Pressable onPress={() => setLegendOpen(true)} style={styles.infoBtn} accessibilityRole="button" accessibilityLabel="Map legend and info">
              <Ionicons name="information-circle-outline" size={18} color={colors.slate700} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.searchBar, focused && styles.searchBarFocused]}>
          <Ionicons name="search" size={17} color={colors.slate400} />
          <TextInput
            ref={inputRef}
            value={search}
            onChangeText={setSearch}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search shops, artisans, landmarks..."
            placeholderTextColor={colors.slate400}
            style={styles.searchInput}
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
            autoCorrect={false}
          />
          {q.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={19} color={colors.slate400} />
            </Pressable>
          ) : null}
          {focused ? (
            <Pressable onPress={() => Keyboard.dismiss()} style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Search">
              <Ionicons name="search" size={15} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable onPress={() => openCopilot(q)} style={styles.aiBtn} accessibilityRole="button" accessibilityLabel="Open AI Co-Pilot">
              <Ionicons name="sparkles" size={13} color={colors.white} />
              <Text style={styles.aiText}>AI</Text>
            </Pressable>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills} keyboardShouldPersistTaps="handled">
          {OFFER_TABS.map((t) => {
            const on = offer === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => {
                  setOffer(t.key);
                  setPeekId(null);
                }}
                style={[styles.pill, on ? styles.pillAllOn : styles.pillOff]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.pillText, on && { color: colors.white }]}>{t.label}</Text>
              </Pressable>
            );
          })}
          <View style={styles.pillDivider} />
          {prefCats.map((c) => {
            const on = pill === c.id;
            const onStyle = c.offering === 'PRODUCT' ? styles.pillOn : c.offering === 'LANDMARK' ? styles.pillAllOn : styles.pillIndigo;
            return (
              <Pressable key={c.id} onPress={() => selectPill(on ? null : c.id)} style={[styles.pill, on ? onStyle : styles.pillOff]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Ionicons name={c.icon as IconName} size={12} color={on ? colors.white : colors.slate700} />
                <Text style={[styles.pillText, on && { color: colors.white }]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Card for the selected place, floats just above the sheet */}
      {peekShown && peekRow ? (
        <Animated.View style={[styles.peekWrap, { bottom: peekBottom }]} onLayout={(e) => setPeekH(e.nativeEvent.layout.height)}>
          <PeekCard
            row={peekRow}
            now={now}
            taken={taken}
            onClose={() => setPeekId(null)}
            onOpenProduct={openDetail}
            onAddProduct={(p) => addToCart(p)}
            onBook={openBooking}
            onStorefront={() => openStorefront(peekRow)}
            onSendRider={() => {
              setPickupPlace(peekRow.place);
              setPeekId(null);
            }}
          />
        </Animated.View>
      ) : null}

      {/* GPS pill (rides above the sheet) */}
      {snap < 2 ? (
        <Animated.View style={[styles.gpsWrap, { bottom: gpsBottom }]}>
          <Pressable onPress={onGps} style={styles.gpsBtn} accessibilityRole="button" accessibilityLabel="Use my GPS">
            <Ionicons name="locate" size={15} color={colors.emerald} />
            <Text style={styles.gpsText}>GPS</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* RESULTS SHEET */}
      <Animated.View style={[styles.sheet, { height: sheetH }]}>
        <View {...pan.panHandlers} style={styles.dragZone}>
          <View style={styles.handle} accessibilityLabel="Drag to resize the list" />
          {split ? (
            <View style={styles.headerRow}>
              <View style={styles.splitTitleRow}>
                <View style={styles.splitDot} />
                <Text style={styles.sectionTitle}>AI Top Picks on Map ({split.length})</Text>
              </View>
              <Pressable
                onPress={() => {
                  setSplit(null);
                  setActiveId(null);
                  openCopilot('20,000mAh power bank under ₦25k');
                }}
                style={styles.backChat}
                accessibilityRole="button"
              >
                <Ionicons name="expand-outline" size={12} color={colors.slate700} />
                <Text style={styles.backChatText}>Back to AI Chat</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.resultsTitle} numberOfLines={1}>{q ? `Search Results for “${q}”` : `Nearby in ${loc.areaName}`}</Text>
                <Text style={styles.resultsSub} numberOfLines={1}>
                  {nearby
                    ? `${rows.length} match${rows.length === 1 ? '' : 'es'} • ${q ? 'Best match first' : 'Sorted by nearest km'}${searchOut?.parsed.maxPrice != null ? ` • under ${formatNaira(searchOut.parsed.maxPrice)}` : ''}${searchOut?.parsed.openNow ? ' • open now' : ''}`
                    : 'Scanning nearby…'}
                </Text>
              </View>
              <Pressable onPress={sendPackage} style={styles.sendBtn} accessibilityRole="button" accessibilityLabel="Send a package">
                <Ionicons name="cube-outline" size={15} color="#34d399" />
                <Text style={styles.sendText}>Send Package</Text>
              </Pressable>
            </View>
          )}
        </View>

        {split ? (
          <ScrollView
            ref={carouselRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + CARD_GAP}
            decelerationRate="fast"
            onMomentumScrollEnd={onCarouselSettled}
            onScrollEndDrag={onCarouselSettled}
            contentContainerStyle={{ gap: CARD_GAP, paddingHorizontal: 16, paddingBottom: 20 }}
          >
            {split.map((p, i) => {
              const active = p.id === activeId;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => openDetail(p)}
                  style={[styles.splitCard, active && styles.splitCardActive]}
                  accessibilityRole="button"
                  accessibilityLabel={`View details for ${p.title}`}
                >
                  <View style={styles.splitTop}>
                    <View style={styles.pinChip}>
                      <Text style={styles.pinChipText}>Pin #{i + 1} • {formatKm(p.distanceKm)}</Text>
                    </View>
                    <Text style={styles.eta}>~{p.etaMins} mins</Text>
                  </View>
                  <Text style={styles.splitTitle} numberOfLines={2}>{p.title}</Text>
                  <Text style={styles.splitMerchant} numberOfLines={1}>{p.merchantName}</Text>
                  <View style={styles.splitBottom}>
                    <View>
                      <Text style={styles.splitPrice}>{formatNaira(p.price)}</Text>
                      <Text style={styles.fee}>+ {formatNaira(p.deliveryFee)} delivery</Text>
                    </View>
                    <Button label="+ Cart" compact onPress={() => addToCart(p)} />
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 100, paddingTop: 4, gap: 8 }} showsVerticalScrollIndicator={false} nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {loc.isFallback && loc.status !== 'loading' ? (
              <Pressable style={styles.locBanner} onPress={() => retryLocation()} accessibilityRole="button">
                <Ionicons name="location-outline" size={18} color="#92400e" />
                <Text style={styles.locBannerText}>
                  {loc.blocked ? 'Location is off, so this is a sample area. Tap to open settings.' : 'Location is off, so this is a sample area. Tap to turn it on.'}
                </Text>
              </Pressable>
            ) : null}

            {searchOut?.relaxed ? <Text style={styles.relaxed}>No exact match for every word. Showing close matches.</Text> : null}

            {!nearby && !loadError ? <ActivityIndicator color={colors.emerald} style={{ marginTop: 20 }} /> : null}
            {loadError ? (
              <View style={{ alignItems: 'center', gap: 8, marginTop: 16 }}>
                <Text style={{ color: '#b91c1c', fontSize: 12 }}>{loadError}</Text>
                <Button label="Retry" onPress={() => load(center)} compact variant="soft" />
              </View>
            ) : null}

            {nearby && rows.length === 0 ? (
              <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
                <Text style={styles.emptyTitle}>No matches under current filters</Text>
                {q ? <Button label="Ask AI (also checks Google Places)" icon="sparkles" compact onPress={() => openCopilot(q)} /> : null}
                <Button label="Adjust Preferences" compact variant={q ? 'soft' : 'primary'} onPress={() => onEditInterests?.()} />
              </View>
            ) : null}

            {rows.slice(0, listLimit).map((r) => (
              <PlaceRow
                key={r.place.id}
                row={r}
                now={now}
                taken={taken}
                onPress={() => focusPlace(r.place)}
                onAdd={() => r.products[0] && addToCart(r.products[0])}
                onBook={() => r.services[0] && openBooking(r.services[0])}
                onDirections={() => openDirections(r.place.coordinate)}
                onDispatch={() => setPickupPlace(r.place)}
              />
            ))}
            {rows.length > listLimit ? (
              <Button label={`Show more (${rows.length - listLimit} more nearby)`} variant="soft" onPress={() => setListLimit((n) => n + PAGE)} />
            ) : null}
          </ScrollView>
        )}
      </Animated.View>

      {/* STICKY CART PILL */}
      {cart && !checkoutOpen ? (
        <View style={styles.cartPill}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cartMain}>
              {cartTotals.count} item{cartTotals.count === 1 ? '' : 's'} • {formatNaira(cartTotals.subtotal)}{' '}
              <Text style={styles.cartFee}>+ {formatNaira(cartTotals.deliveryFee)} del.</Text>
            </Text>
            <Text style={styles.cartMerchant} numberOfLines={1}>{cart.merchantName} • ~{cart.etaMins} mins</Text>
          </View>
          <Pressable onPress={() => setCheckoutOpen(true)} style={styles.checkoutBtn} accessibilityRole="button" accessibilityLabel="Checkout">
            <Text style={styles.checkoutText}>Checkout</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.slate900} />
          </Pressable>
        </View>
      ) : null}

      <CoPilotSheet
        visible={copilotOpen}
        initialQuery={copilotQuery}
        onClose={() => setCopilotOpen(false)}
        onShowOnMap={enterSplit}
        onPickupPlace={setPickupPlace}
        onBookOffering={openBooking}
      />
      <LocationPickerSheet visible={locOpen} onClose={() => setLocOpen(false)} />
      <MapLegendModal
        visible={legendOpen}
        onClose={() => setLegendOpen(false)}
        onEditPreferences={() => {
          setLegendOpen(false);
          onEditInterests?.();
        }}
      />
      <ProductDetailModal product={detail} onClose={() => setDetail(null)} />
      <ParcelSheet visible={parcelOpen} onClose={() => setParcelOpen(false)} onBooked={goDeliveries} />
      <CheckoutSheet visible={checkoutOpen} onClose={() => setCheckoutOpen(false)} onPlaced={goDeliveries} />
      <PlacePickupSheet place={pickupPlace} onClose={() => setPickupPlace(null)} onDispatched={goDeliveries} />
      <StorefrontModal
        data={storefront}
        now={now}
        onClose={() => setStorefront(null)}
        onBook={openBooking}
        onOpenProduct={(p) => {
          setStorefront(null);
          setTimeout(() => setDetail(p), 260);
        }}
        onAddProduct={(p) => addToCart(p)}
      />
      <BookingSheet offering={bookingOffering} onClose={() => setBookingOffering(null)} onBooked={onBooked} />
      <CartConflictOverlay />
    </View>
  );
}

// ------------------------------------------------------------------ pieces

/** One result: icon, name, distance, what it offers (item, service or blurb) and the right action for it. */
function PlaceRow({
  row,
  now,
  taken,
  onPress,
  onAdd,
  onBook,
  onDirections,
  onDispatch,
}: {
  row: Row;
  now: Date;
  taken: ReadonlySet<string>;
  onPress: () => void;
  onAdd: () => void;
  onBook: () => void;
  onDirections: () => void;
  onDispatch: () => void;
}) {
  const { place } = row;
  const cat = catOf(place.categoryId);
  const tier = tierOf(row);
  const sv = row.services[0];
  const pr = row.products[0];
  const more = tier === '1A' ? row.products.length - 1 : 0;
  const home = tier === '1B' && sv && supportsHome(sv);

  const itemLine = tier === '1B' ? sv.title : tier === '1A' ? pr.title : place.blurb;
  const metaLine =
    tier === '1B'
      ? `${cat.label} • ${formatNaira(sv.price)}`
      : tier === '1A'
        ? `${cat.label} • ${formatNaira(pr.price)}`
        : `${cat.label} • ${openStatus(place, now).label}`;

  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Show ${place.name} on the map`}>
      <View style={[styles.rowIcon, { backgroundColor: tier === '1A' ? colors.emerald : tier === '1B' ? colors.indigo : '#1e293b' }]}>
        <Ionicons name={cat.icon as IconName} size={19} color={tier === '2' ? '#fbbf24' : colors.white} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.rowNameLine}>
          <Text style={styles.rowName} numberOfLines={1}>{place.name}</Text>
          <View style={styles.kmChip}><Text style={styles.kmText}>{formatKm(place.distanceKm)}</Text></View>
          {home ? (
            <View style={styles.homeChip}><Text style={styles.homeChipText}>Home</Text></View>
          ) : null}
        </View>
        <Text style={styles.rowItem} numberOfLines={1}>
          {itemLine}
          {more > 0 ? `  +${more} more` : ''}
        </Text>
        <Text style={[styles.rowMeta, tier === '1B' && { color: colors.indigoDark }]} numberOfLines={1}>{metaLine}</Text>
        {tier === '1B' ? <Text style={styles.rowNext} numberOfLines={1}>{nextSlotLabel(sv, now, taken)}</Text> : null}
      </View>
      {tier === '1A' ? (
        <Pressable onPress={onAdd} style={styles.addBtn} accessibilityRole="button" accessibilityLabel={`Add ${pr.title} to cart`}>
          <Text style={styles.addText}>+ Cart</Text>
        </Pressable>
      ) : tier === '1B' ? (
        <Pressable onPress={onBook} style={styles.bookRowBtn} accessibilityRole="button" accessibilityLabel={`${bookLabel(sv)}: ${sv.title}`}>
          <Text style={styles.addText}>{bookLabel(sv)}</Text>
        </Pressable>
      ) : (
        <Pressable onPress={cat.offering === 'PRODUCT' ? onDispatch : onDirections} style={styles.dispatchBtn} accessibilityRole="button">
          <Text style={styles.dispatchText}>{cat.offering === 'PRODUCT' ? 'Dispatch' : 'Directions'}</Text>
        </Pressable>
      )}
    </Pressable>
  );
}

/** The card above the sheet for the tapped pin. What it offers depends on the tier. */
function PeekCard({
  row,
  now,
  taken,
  onClose,
  onOpenProduct,
  onAddProduct,
  onBook,
  onStorefront,
  onSendRider,
}: {
  row: Row;
  now: Date;
  taken: ReadonlySet<string>;
  onClose: () => void;
  onOpenProduct: (p: Product) => void;
  onAddProduct: (p: Product) => void;
  onBook: (o: ServiceOffering) => void;
  onStorefront: () => void;
  onSendRider: () => void;
}) {
  const { place, products, services } = row;
  const cat = catOf(place.categoryId);
  const tier = tierOf(row);
  const st = openStatus(place, now);
  const sv = services[0];
  const chipText = tier === '1A' ? 'Instant Product' : tier === '1B' ? (place.kind === 'STAY' ? 'Stay / Hospitality' : 'Bookable Service') : 'Landmark / POI';
  const chipBg = tier === '1A' ? '#d1fae5' : tier === '1B' ? colors.indigoSoft : '#fef3c7';
  const chipFg = tier === '1A' ? '#065f46' : tier === '1B' ? colors.indigoDark : '#92400e';
  const home = tier === '1B' && services.some(supportsHome);

  return (
    <View style={styles.peek}>
      <View style={styles.peekTop}>
        <View style={{ flex: 1 }}>
          <View style={styles.peekChips}>
            <View style={[styles.tierChip, { backgroundColor: chipBg }]}>
              <Text style={[styles.tierChipText, { color: chipFg }]}>{chipText}</Text>
            </View>
            {home ? (
              <View style={styles.homeChip}><Text style={styles.homeChipText}>Home Service Available</Text></View>
            ) : null}
            <Text style={styles.peekDist}>{formatKm(place.distanceKm)} away</Text>
          </View>
          <Text style={styles.peekName} numberOfLines={2}>{place.name}</Text>
          <Text style={styles.peekBlurb} numberOfLines={2}>{cat.label} · {place.blurb}</Text>
          <Text style={[styles.peekStatus, { color: st.open ? colors.emeraldDark : '#b91c1c' }]}>
            <Text style={{ color: colors.amber }}>★ {place.rating.toFixed(1)} </Text>
            <Text style={{ color: colors.slate500, fontWeight: '600' }}>({place.reviewCount}) · </Text>
            {st.label}
          </Text>
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
          <Ionicons name="close" size={20} color={colors.slate400} />
        </Pressable>
      </View>

      {tier === '1B' && sv ? (
        <View style={styles.featured}>
          <View style={{ flex: 1 }}>
            <Text style={styles.featuredTitle} numberOfLines={2}>{sv.title}</Text>
            <Text style={styles.featuredNext}>{nextSlotLabel(sv, now, taken)}</Text>
          </View>
          <Text style={styles.featuredPrice}>{formatNaira(sv.price)}</Text>
        </View>
      ) : null}

      {tier === '1A' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} nestedScrollEnabled>
          {products.map((p) => (
            <Pressable key={p.id} style={styles.mini} onPress={() => onOpenProduct(p)} accessibilityRole="button" accessibilityLabel={`View details for ${p.title}`}>
              <Text style={styles.miniTitle} numberOfLines={2}>{p.title}</Text>
              <View style={styles.miniBottom}>
                <View>
                  <Text style={styles.miniPrice}>{formatNaira(p.price)}</Text>
                  <Text style={styles.miniFee}>+ {formatNaira(p.deliveryFee)} del.</Text>
                </View>
                <Pressable onPress={() => onAddProduct(p)} style={styles.miniAdd} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Add ${p.title} to cart`}>
                  <Ionicons name="add" size={18} color={colors.white} />
                </Pressable>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.peekActions}>
        {tier === '1B' && sv ? (
          <Pressable onPress={() => onBook(sv)} style={styles.bookPeekBtn} accessibilityRole="button">
            <Ionicons name="calendar-outline" size={15} color={colors.white} />
            <Text style={styles.riderText}>{bookLabel(sv)}</Text>
          </Pressable>
        ) : null}
        {tier !== '2' ? (
          <Pressable onPress={onStorefront} style={styles.dirBtn} accessibilityRole="button">
            <Ionicons name="storefront-outline" size={15} color={colors.emeraldDark} />
            <Text style={styles.dirText}>View Storefront</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => openDirections(place.coordinate)} style={styles.dirBtn} accessibilityRole="button">
          <Ionicons name="navigate-outline" size={15} color={colors.emeraldDark} />
          <Text style={styles.dirText}>Directions</Text>
        </Pressable>
        {tier === '2' && cat.offering === 'PRODUCT' ? (
          <Pressable onPress={onSendRider} style={styles.riderBtn} accessibilityRole="button">
            <Ionicons name="bicycle-outline" size={15} color={colors.white} />
            <Text style={styles.riderText}>Rider Pickup</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  mapArea: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.map, borderTopWidth: 1, borderTopColor: colors.slate200 },
  radarWrap: { position: 'absolute', top: 0, left: 0, right: 0 },

  // header
  header: { backgroundColor: BG, paddingHorizontal: 12, paddingBottom: 8, gap: 8, zIndex: 30, elevation: 30 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  locPill: {
    flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.white,
    borderWidth: 1, borderColor: colors.slate200, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 5,
  },
  locName: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 9, fontWeight: '700', color: colors.slate500 },
  prefsPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16,
    backgroundColor: colors.emeraldSoft, borderWidth: 1, borderColor: colors.emeraldBorder,
  },
  prefsText: { fontSize: 11, fontWeight: '800', color: colors.emeraldDark },
  infoBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200, alignItems: 'center', justifyContent: 'center' },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.white, borderRadius: 16,
    borderWidth: 1, borderColor: colors.slate200, paddingLeft: 12, paddingRight: 6, paddingVertical: 6,
  },
  searchBarFocused: { borderColor: colors.emerald, borderWidth: 1.5 },
  searchInput: { flex: 1, fontSize: 13, fontWeight: '500', color: colors.slate900, paddingVertical: 4 },
  searchBtn: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  aiBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, height: 34, borderRadius: 12, backgroundColor: colors.emerald },
  aiText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  pills: { gap: 6, paddingRight: 12, alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, height: 30, borderRadius: 15 },
  pillOff: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  pillOn: { backgroundColor: colors.emerald },
  pillAllOn: { backgroundColor: colors.slate900 },
  pillText: { fontSize: 11, fontWeight: '800', color: colors.slate700 },

  // GPS pill
  gpsWrap: { position: 'absolute', right: 12, zIndex: 15, elevation: 15 },
  gpsBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, height: 34, borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.97)', borderWidth: 1, borderColor: colors.slate200, elevation: 4,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 1 },
  },
  gpsText: { fontSize: 11, fontWeight: '800', color: colors.slate900 },

  // peek card
  peekWrap: { position: 'absolute', left: 12, right: 12, zIndex: 10 },
  peek: { backgroundColor: colors.white, borderRadius: 20, padding: 12, gap: 10, borderWidth: 1, borderColor: colors.slate200, elevation: 8 },
  peekTop: { flexDirection: 'row', gap: 8 },
  peekChips: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  tierChip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  tierChipText: { fontSize: 9, fontWeight: '800' },
  peekDist: { fontSize: 10, fontWeight: '700', color: colors.slate500 },
  peekName: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  peekBlurb: { fontSize: 12, color: colors.slate700, marginTop: 1 },
  peekStatus: { fontSize: 11, fontWeight: '700', marginTop: 3 },
  mini: { width: 168, padding: 8, gap: 6, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.slate200 },
  miniTitle: { fontSize: 11, fontWeight: '700', color: colors.slate900, minHeight: 28 },
  miniBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  miniPrice: { fontSize: 13, fontWeight: '900', color: colors.emeraldDark },
  miniFee: { fontSize: 9, color: colors.slate500 },
  miniAdd: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  peekActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dirBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17, borderWidth: 1, borderColor: colors.slate200, backgroundColor: colors.white },
  dirText: { fontSize: 12, fontWeight: '800', color: colors.emeraldDark },
  riderBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: colors.slate900 },
  riderText: { fontSize: 12, fontWeight: '800', color: colors.white },
  bookPeekBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: colors.indigo },
  featured: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: colors.indigoSoft, borderWidth: 1, borderColor: colors.indigoBorder },
  featuredTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  featuredNext: { fontSize: 11, fontWeight: '800', color: colors.indigoDark, marginTop: 2 },
  featuredPrice: { fontSize: 15, fontWeight: '900', color: colors.indigoDark },
  homeChip: { backgroundColor: '#fef3c7', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  homeChipText: { fontSize: 9, fontWeight: '800', color: '#92400e' },
  rowNext: { fontSize: 10, fontWeight: '800', color: colors.indigo, marginTop: 1 },
  bookRowBtn: { paddingHorizontal: 11, height: 32, borderRadius: 12, backgroundColor: colors.indigo, alignItems: 'center', justifyContent: 'center' },
  pillIndigo: { backgroundColor: colors.indigo },
  pillDivider: { width: 1, height: 18, backgroundColor: colors.slate200, marginHorizontal: 2 },

  // sheet
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 12, backgroundColor: colors.white,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', elevation: 10,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, borderTopWidth: 1, borderTopColor: colors.slate200,
  },
  dragZone: { paddingHorizontal: 14, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#cbd5e1', alignSelf: 'center', marginTop: 8, marginBottom: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resultsTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  resultsSub: { fontSize: 10, color: colors.slate500, marginTop: 1 },
  sendBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, height: 34, borderRadius: 13, backgroundColor: colors.slate900 },
  sendText: { fontSize: 11, fontWeight: '800', color: colors.white },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900, flexShrink: 1 },
  emptyTitle: { fontSize: 13, fontWeight: '800', color: colors.slate700 },
  relaxed: { fontSize: 12, color: colors.slate500 },
  locBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amberBorder },
  locBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#78350f' },

  // result rows
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowNameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowName: { flexShrink: 1, fontSize: 12, fontWeight: '800', color: colors.slate900 },
  kmChip: { backgroundColor: colors.slate100, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  kmText: { fontSize: 9, fontWeight: '700', color: colors.slate700 },
  rowItem: { fontSize: 11, color: colors.slate700, marginTop: 1 },
  rowMeta: { fontSize: 10, fontWeight: '700', color: colors.emeraldDark, marginTop: 2 },
  addBtn: { paddingHorizontal: 11, height: 32, borderRadius: 12, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 11, fontWeight: '800', color: colors.white },
  dispatchBtn: { paddingHorizontal: 11, height: 32, borderRadius: 12, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  dispatchText: { fontSize: 10, fontWeight: '800', color: colors.slate900 },

  // split (Top Picks) cards
  splitTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  splitDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.emerald },
  backChat: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.slate100, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  backChatText: { fontSize: 11, fontWeight: '800', color: colors.slate700 },
  splitCard: { width: CARD_W, gap: 6, padding: 12, marginTop: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate200, backgroundColor: colors.white },
  splitCardActive: { borderWidth: 2, borderColor: colors.emerald, backgroundColor: colors.emeraldSoft },
  splitTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pinChip: { backgroundColor: colors.emerald, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pinChipText: { color: colors.white, fontSize: 11, fontWeight: '800' },
  eta: { fontSize: 11, fontWeight: '800', color: colors.emeraldDark },
  splitTitle: { fontSize: 14, fontWeight: '800', color: colors.slate900, minHeight: 36 },
  splitMerchant: { fontSize: 12, color: colors.slate500 },
  splitBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4, borderTopWidth: 1, borderTopColor: colors.slate100, paddingTop: 8 },
  splitPrice: { fontSize: 15, fontWeight: '900', color: colors.slate900 },
  fee: { fontSize: 10, fontWeight: '500', color: colors.slate500 },

  // cart pill
  cartPill: {
    position: 'absolute', left: 12, right: 12, bottom: 8, zIndex: 20, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.slate900, borderRadius: radius.md, padding: 10, paddingLeft: 14, elevation: 12,
  },
  cartMain: { color: colors.white, fontSize: 12, fontWeight: '800' },
  cartFee: { color: '#34d399', fontSize: 10, fontWeight: '600' },
  cartMerchant: { color: colors.slate400, fontSize: 10, marginTop: 1 },
  checkoutBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#10b981', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  checkoutText: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
});
