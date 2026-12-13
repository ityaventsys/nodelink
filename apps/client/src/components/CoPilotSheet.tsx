import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { openStatus } from '../domain/hours';
import { nextSlotLabel, takenSlotKeys } from '../domain/booking';
import type { AiSearchResult, Place, Product, ServiceOffering } from '../domain/types';
import { openDirections } from '../lib/directions';
import { getCategory } from '../mock/categories';
import { useUserCenter } from '../state/locationStore';
import { useApp } from '../state/AppProvider';
import { usePreferences } from '../state/preferences';
import { api } from '../services';
import { useAddToCart } from '../state/useAddToCart';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from './useKeyboardOffset';
import { colors, radius } from '../theme';
import { CartConflictOverlay } from './CartConflictOverlay';
import { Button, Chip, formatNaira } from './ui';

const RADII = [3, 5, 10, 15];
type SortMode = 'relevance' | 'price' | 'distance';

export function CoPilotSheet({
  visible,
  initialQuery,
  onClose,
  onShowOnMap,
  onPickupPlace,
  onBookOffering,
}: {
  visible: boolean;
  initialQuery: string;
  onClose: () => void;
  onShowOnMap: (products: Product[]) => void;
  /** Tier 2: caller opens the dispatch sheet (one Modal at a time). */
  onPickupPlace: (place: Place) => void;
  /** A bookable service or stay was chosen: the caller closes this sheet and opens the booking sheet. */
  onBookOffering: (o: ServiceOffering) => void;
}) {
  const addToCart = useAddToCart();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOffset();
  const { center, areaName } = useUserCenter();
  const prefs = usePreferences();
  const { bookings } = useApp();
  const prefsRef = useRef(prefs.categoryIds);
  prefsRef.current = prefs.categoryIds;
  const centerRef = useRef(center);
  centerRef.current = center;

  const [input, setInput] = useState('');
  const [radiusKm, setRadiusKm] = useState(5);
  const [status, setStatus] = useState<string | null>(null);
  const [result, setResult] = useState<AiSearchResult | null>(null);
  const [sort, setSort] = useState<SortMode>('relevance');
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (query: string, radius: number) => {
    const q = query.trim();
    if (!q) return;
    setError(null);
    setSort('relevance');
    setResult(null);
    setStatus('Searching NodeLink merchants…');
    const pending = api.searchHybrid(q, radius, centerRef.current, prefsRef.current);
    setTimeout(() => setStatus((s) => (s ? 'Checking Google Places for more…' : s)), 450);
    try {
      setResult(await pending);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    setInput('');
    if (initialQuery.trim()) {
      run(initialQuery, radiusKm);
    } else {
      setResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialQuery]);

  const tier1 = useMemo(() => {
    const list = [...(result?.tier1 ?? [])];
    if (sort === 'price') list.sort((a, b) => a.price - b.price);
    if (sort === 'distance') list.sort((a, b) => a.distanceKm - b.distanceKm);
    return list;
  }, [result, sort]);

  const cycleRadius = () => {
    const next = RADII[(RADII.indexOf(radiusKm) + 1) % RADII.length];
    setRadiusKm(next);
    if (result) run(result.query, next);
  };

  const compareTop2 = () => {
    if (tier1.length < 2) {
      Alert.alert('Compare', 'Need at least two NodeLink results to compare.');
      return;
    }
    const [a, b] = tier1;
    const cheaper = a.price <= b.price ? a : b;
    Alert.alert(
      'Top 2 compared',
      `#1 ${a.title}\n${formatNaira(a.price)} • ${a.distanceKm} km • ~${a.etaMins} mins\n\n` +
        `#2 ${b.title}\n${formatNaira(b.price)} • ${b.distanceKm} km • ~${b.etaMins} mins\n\n` +
        `Cheaper: ${cheaper.merchantName}`,
    );
  };

  const services = result?.services ?? [];
  const noResults = result && tier1.length === 0 && services.length === 0 && result.tier2.length === 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close AI Co-Pilot" />
      <View style={[styles.sheet, { bottom: kb }]}>
        <View style={styles.header}>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={16} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>NodeLink AI Discovery Co-Pilot</Text>
            <Text style={styles.sub}>Hybrid Catalog + Google Places Engine</Text>
          </View>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={18} color={colors.slate700} />
          </Pressable>
        </View>

        <View style={styles.nearRow}>
          <Ionicons name="location" size={14} color={colors.emerald} />
          <Text style={styles.nearText}>Near <Text style={{ fontWeight: '800' }}>{areaName}</Text> · {prefs.categoryIds.length} interests</Text>
          <Pressable onPress={cycleRadius} style={styles.radiusPill} accessibilityLabel={`Radius ${radiusKm} kilometres`}>
            <Text style={styles.radiusText}>• {radiusKm} km ▾</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {status ? (
            <View style={styles.statusRow}>
              <ActivityIndicator size="small" color={colors.emerald} />
              <Text style={styles.statusText}>{status}</Text>
            </View>
          ) : null}

          {error ? <Text style={{ color: '#b91c1c', fontSize: 12 }}>{error}</Text> : null}

          {!status && !result && !error ? (
            <Text style={styles.hint}>
              Ask for a product (e.g. “20,000mAh power bank under ₦25k”) or a service (e.g. “solar repair near Wuse 2”).
            </Text>
          ) : null}

          {noResults ? (
            <Text style={styles.hint}>No matches within {result?.radiusKm} km. Tap the radius pill to widen the search.</Text>
          ) : null}

          {services.length > 0 ? (
            <>
              <View style={styles.tierRow}>
                <Text style={[styles.tierLabel, { color: colors.indigoDark }]}>TIER 1B • BOOK A SLOT OR RESERVE A STAY</Text>
                <Text style={styles.swipe}>Swipe →</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
                {services.map((sv) => {
                  const stay = sv.kind === 'STAY';
                  const modes = sv.mode === 'BOTH' ? 'In-Shop or Home' : sv.mode === 'HOME_CALL' ? 'Home Service' : sv.mode === 'IN_SHOP' ? 'In-Shop' : null;
                  return (
                    <View key={sv.id} style={[styles.prodCard, styles.bookCard]}>
                      <View style={styles.prodTop}>
                        <View style={styles.bookChip}><Text style={styles.bookChipText}>{stay ? 'Stay' : 'Bookable'}</Text></View>
                        <Text style={styles.dist}>{sv.distanceKm} km</Text>
                      </View>
                      <Text style={styles.prodTitle} numberOfLines={2}>{sv.title}</Text>
                      <View style={styles.merchantRow}>
                        <Ionicons name="checkmark-circle-outline" size={13} color={colors.indigo} />
                        <Text style={[styles.merchant, { color: colors.indigoDark }]} numberOfLines={1}>{sv.merchantName}</Text>
                      </View>
                      <Text style={styles.nextSlot}>{nextSlotLabel(sv, new Date(), takenSlotKeys(bookings))}</Text>
                      <View style={styles.priceRow}>
                        <Text style={[styles.price, { color: colors.indigoDark }]}>{formatNaira(sv.price)}</Text>
                        <Text style={styles.fee}>{sv.durationMinutes ? `${sv.durationMinutes} mins` : stay ? 'per night' : 'per table'}{modes ? ` • ${modes}` : ''}</Text>
                      </View>
                      <Pressable
                        onPress={() => {
                          onClose();
                          onBookOffering(sv);
                        }}
                        style={styles.bookBtn}
                        accessibilityRole="button"
                        accessibilityLabel={`${stay ? 'Reserve' : 'Book'} ${sv.title}`}
                      >
                        <Ionicons name="calendar-outline" size={15} color={colors.white} />
                        <Text style={styles.bookBtnText}>{stay ? 'Reserve Stay' : 'Book Slot'}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          {tier1.length > 0 ? (
            <>
              <View style={styles.tierRow}>
                <Text style={styles.tierLabel}>TIER 1A • INSTANT NODELINK CHECKOUT</Text>
                <Text style={styles.swipe}>Swipe →</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {tier1.map((p, i) => (
                  <View key={p.id} style={styles.prodCard}>
                    <View style={styles.prodTop}>
                      <Chip label={`#${i + 1} Match`} />
                      <Text style={styles.dist}>{p.distanceKm} km</Text>
                    </View>
                    <View style={[styles.prodImg, { backgroundColor: p.accent }]}>
                      <Ionicons name={p.icon as never} size={34} color={colors.white} />
                    </View>
                    <Text style={styles.prodTitle} numberOfLines={2}>{p.title}</Text>
                    <View style={styles.merchantRow}>
                      <Ionicons name="checkmark-circle-outline" size={13} color={colors.emerald} />
                      <Text style={styles.merchant} numberOfLines={1}>{p.merchantName}</Text>
                    </View>
                    <View style={styles.priceRow}>
                      <Text style={styles.price}>{formatNaira(p.price)}</Text>
                      <Text style={styles.fee}>+ {formatNaira(p.deliveryFee)} • ~{p.etaMins} mins</Text>
                    </View>
                    <Button label="Add to Cart" icon="add" onPress={() => addToCart(p)} compact />
                  </View>
                ))}
              </ScrollView>
            </>
          ) : null}

          {result && result.tier2.length > 0 ? (
            <View style={styles.tier2}>
              <View style={styles.tierRow}>
                <Text style={styles.tier2Title}>More Nearby Places via Google ({result.tier2.length})</Text>
                <Text style={styles.swipe}>Tier 2 Fallback</Text>
              </View>
              {result.tier2.map((pl) => {
                const cat = getCategory(pl.categoryId);
                const st = openStatus(pl, new Date());
                return (
                  <View key={pl.id} style={styles.placeCard}>
                    <Text style={styles.placeName}>{pl.name}</Text>
                    <Text style={styles.placeAddr}>{cat.label} · {pl.address}</Text>
                    <Text style={styles.placeMeta}>
                      <Text style={{ color: colors.amber, fontWeight: '800' }}>★ {pl.rating.toFixed(1)}</Text> ({pl.reviewCount} reviews) •{' '}
                      <Text style={{ color: st.open ? colors.emerald : '#b91c1c', fontWeight: '700' }}>{st.label}</Text>
                    </Text>
                    {cat.offering === 'PRODUCT' ? (
                      <Button
                        label="Send Rider to Pick Up"
                        icon="bicycle-outline"
                        variant="dark"
                        compact
                        onPress={() => {
                          onClose();
                          onPickupPlace(pl);
                        }}
                      />
                    ) : (
                      <Button label="Directions" icon="navigate-outline" variant="dark" compact onPress={() => openDirections(pl.coordinate)} />
                    )}
                  </View>
                );
              })}
            </View>
          ) : null}

          {tier1.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 14 }}>
              <Pressable
                style={[styles.refine, { backgroundColor: colors.emerald }]}
                onPress={() => {
                  onShowOnMap(tier1);
                  onClose();
                }}
              >
                <Ionicons name="map-outline" size={13} color={colors.white} />
                <Text style={[styles.refineText, { color: colors.white }]}>Show on Map</Text>
              </Pressable>
              <Pressable style={styles.refine} onPress={() => setSort('price')}>
                <Text style={styles.refineText}>Cheaper options</Text>
              </Pressable>
              <Pressable style={styles.refine} onPress={() => setSort('distance')}>
                <Text style={styles.refineText}>Closest to me</Text>
              </Pressable>
              <Pressable style={styles.refine} onPress={compareTop2}>
                <Text style={styles.refineText}>Compare top 2</Text>
              </Pressable>
            </ScrollView>
          ) : null}
        </ScrollView>

        <View style={[styles.inputBar, { paddingBottom: kb > 0 ? 12 : 12 + insets.bottom }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask follow-up (e.g. cheaper, solar repair…)"
            placeholderTextColor={colors.slate400}
            style={styles.input}
            returnKeyType="send"
            onSubmitEditing={() => {
              run(input, radiusKm);
              setInput('');
            }}
          />
          <Pressable
            style={styles.send}
            accessibilityRole="button"
            accessibilityLabel="Send"
            onPress={() => {
              run(input, radiusKm);
              setInput('');
            }}
          >
            <Ionicons name="arrow-up" size={18} color={colors.white} />
          </Pressable>
        </View>
      </View>
      <CartConflictOverlay />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '12%',
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingBottom: 8 },
  aiBadge: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  sub: { fontSize: 11, color: colors.slate500 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  nearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 14,
    padding: 8,
    borderRadius: 12,
    backgroundColor: colors.slate100,
  },
  nearText: { flex: 1, fontSize: 12, color: colors.slate700 },
  radiusPill: { backgroundColor: colors.white, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1, borderColor: colors.slate200 },
  radiusText: { fontSize: 11, fontWeight: '800', color: colors.emeraldDark },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  statusText: { fontSize: 12, color: colors.slate500, fontWeight: '600' },
  hint: { fontSize: 12, color: colors.slate500, lineHeight: 18, paddingVertical: 8 },
  tierRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, marginTop: 4 },
  tierLabel: { fontSize: 10, fontWeight: '800', color: colors.emeraldDark, letterSpacing: 0.4 },
  swipe: { fontSize: 10, color: colors.slate400 },
  bookCard: { borderColor: colors.indigoBorder, backgroundColor: colors.indigoSoft },
  bookChip: { backgroundColor: colors.indigo, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  bookChipText: { fontSize: 10, fontWeight: '800', color: colors.white },
  nextSlot: { fontSize: 11, fontWeight: '800', color: colors.indigoDark },
  bookBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.indigo },
  bookBtnText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  prodCard: { width: 236, borderWidth: 1, borderColor: colors.slate200, borderRadius: radius.md, padding: 10, gap: 6, backgroundColor: colors.white },
  prodTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dist: { fontSize: 11, color: colors.slate500, fontWeight: '600' },
  prodImg: { height: 92, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  prodTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900, minHeight: 34 },
  merchantRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  merchant: { fontSize: 11, color: colors.emeraldDark, fontWeight: '700', flex: 1 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { fontSize: 14, fontWeight: '900', color: colors.emeraldDark },
  fee: { fontSize: 10, color: colors.slate500 },
  tier2: { marginTop: 14, padding: 10, borderRadius: radius.md, backgroundColor: colors.slate100, gap: 8 },
  tier2Title: { fontSize: 12, fontWeight: '800', color: colors.slate900, flex: 1 },
  placeCard: { backgroundColor: colors.white, borderRadius: 12, padding: 10, gap: 4 },
  placeName: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  placeAddr: { fontSize: 11, color: colors.slate500 },
  placeMeta: { fontSize: 11, color: colors.slate500, marginBottom: 4 },
  refine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.slate100,
  },
  refineText: { fontSize: 11, fontWeight: '800', color: colors.slate900 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: colors.slate200,
    backgroundColor: colors.white,
  },
  input: { flex: 1, backgroundColor: colors.slate100, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: colors.slate900 },
  send: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
});
