import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextSlotLabel, takenSlotKeys } from '../domain/booking';
import { openStatus } from '../domain/hours';
import type { Place, Product, ServiceOffering } from '../domain/types';
import { openDirections } from '../lib/directions';
import { formatKm } from '../lib/geo';
import { getCategory } from '../mock/categories';
import { useApp } from '../state/AppProvider';
import { colors, radius } from '../theme';
import { CartConflictOverlay } from './CartConflictOverlay';
import { formatNaira, type IconName } from './ui';

export interface StorefrontData {
  place: Place;
  products: Product[];
  services: ServiceOffering[];
}

/**
 * A merchant's full storefront. Hybrid businesses (a beauty studio that books Soft Glam Makeup AND sells
 * wigs, a hotel that books rooms AND room-service platters) show both here: services are booked into a
 * slot (no cart), retail add-ons go into the cart.
 */
export function StorefrontModal({
  data,
  now,
  onClose,
  onBook,
  onOpenProduct,
  onAddProduct,
}: {
  data: StorefrontData | null;
  now: Date;
  onClose: () => void;
  onBook: (o: ServiceOffering) => void;
  onOpenProduct: (p: Product) => void;
  onAddProduct: (p: Product) => void;
}) {
  const insets = useSafeAreaInsets();
  const { bookings } = useApp();
  if (!data) return <Modal visible={false} transparent />;

  const { place, products, services } = data;
  const cat = getCategory(place.categoryId);
  const st = openStatus(place, now);
  const taken = takenSlotKeys(bookings);
  const stay = place.kind === 'STAY';
  const hybrid = services.length > 0 && products.length > 0;

  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={20} color={colors.slate900} />
          </Pressable>
          <Text style={styles.topTitle}>Storefront</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom, gap: 14 }} showsVerticalScrollIndicator={false}>
          {/* header */}
          <View style={styles.header}>
            <View style={[styles.catIcon, { backgroundColor: services.length ? colors.indigo : colors.emerald }]}>
              <Ionicons name={cat.icon as IconName} size={26} color={colors.white} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.chipRow}>
                <View style={[styles.chip, { backgroundColor: services.length ? colors.indigoSoft : '#d1fae5' }]}>
                  <Text style={[styles.chipText, { color: services.length ? colors.indigoDark : '#065f46' }]}>
                    {hybrid ? 'Hybrid Storefront' : services.length ? (stay ? 'Stay / Hospitality' : 'Bookable Service') : 'Instant Product'}
                  </Text>
                </View>
                <Text style={styles.dist}>{formatKm(place.distanceKm)} away</Text>
              </View>
              <Text style={styles.name}>{place.name}</Text>
              <Text style={styles.sub}>{cat.label} · {place.address}</Text>
              <Text style={[styles.status, { color: st.open ? colors.emeraldDark : '#b91c1c' }]}>
                <Text style={{ color: colors.amber }}>★ {place.rating.toFixed(1)} </Text>
                <Text style={{ color: colors.slate500, fontWeight: '600' }}>({place.reviewCount}) · </Text>
                {st.label}
              </Text>
            </View>
          </View>

          {/* services and stays: booked, never carted */}
          {services.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.sectionLabel}>{stay ? 'RESERVE A STAY' : 'BOOK A SERVICE'}</Text>
              {services.map((sv, i) => (
                <ServiceCard key={sv.id} sv={sv} featured={i === 0} next={nextSlotLabel(sv, now, taken)} onBook={() => onBook(sv)} />
              ))}
            </View>
          ) : null}

          {/* retail */}
          {products.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.sectionLabel}>{hybrid ? 'RETAIL ADD-ONS (DELIVERED BY HUB RIDER)' : 'PRODUCTS'}</Text>
              {products.map((p) => (
                <Pressable key={p.id} style={styles.product} onPress={() => onOpenProduct(p)} accessibilityRole="button" accessibilityLabel={`View details for ${p.title}`}>
                  <View style={[styles.productTile, { backgroundColor: p.accent }]}>
                    <Ionicons name={p.icon as IconName} size={20} color={colors.white} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.productTitle} numberOfLines={2}>{p.title}</Text>
                    <Text style={styles.productPrice}>
                      {formatNaira(p.price)} <Text style={styles.fee}>+ {formatNaira(p.deliveryFee)} delivery</Text>
                    </Text>
                  </View>
                  <Pressable onPress={() => onAddProduct(p)} style={styles.addBtn} accessibilityRole="button" accessibilityLabel={`Add ${p.title} to cart`}>
                    <Text style={styles.addText}>+ Cart</Text>
                  </Pressable>
                </Pressable>
              ))}
            </View>
          ) : null}

          <Pressable onPress={() => openDirections(place.coordinate)} style={styles.directions} accessibilityRole="button">
            <Ionicons name="navigate-outline" size={16} color={colors.emeraldDark} />
            <Text style={styles.directionsText}>Directions</Text>
          </Pressable>
        </ScrollView>
        <CartConflictOverlay />
      </View>
    </Modal>
  );
}

function ServiceCard({ sv, featured, next, onBook }: { sv: ServiceOffering; featured: boolean; next: string; onBook: () => void }) {
  const stay = sv.kind === 'STAY';
  const modes = sv.mode === 'BOTH' ? ['In-Shop', 'Home Service'] : sv.mode === 'HOME_CALL' ? ['Home Service'] : sv.mode === 'IN_SHOP' ? ['In-Shop'] : [];
  return (
    <View style={[styles.service, featured && styles.serviceFeatured]}>
      {featured ? (
        <View style={styles.featuredTag}><Text style={styles.featuredText}>FEATURED</Text></View>
      ) : null}
      <View style={styles.serviceTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.serviceTitle}>{sv.title}</Text>
          <View style={styles.badges}>
            {sv.durationMinutes ? <Badge label={`${sv.durationMinutes} mins`} /> : <Badge label={stay ? 'Per night' : 'Per table'} />}
            {modes.map((m) => (
              <Badge key={m} label={m} tone="amber" />
            ))}
          </View>
        </View>
        <Text style={styles.servicePrice}>{formatNaira(sv.price)}</Text>
      </View>
      <Text style={styles.next}>{next}</Text>
      <Pressable onPress={onBook} style={styles.bookBtn} accessibilityRole="button" accessibilityLabel={`${stay ? 'Reserve' : 'Book'} ${sv.title}`}>
        <Ionicons name="calendar-outline" size={16} color={colors.white} />
        <Text style={styles.bookText}>{stay ? 'Reserve Stay' : 'Book Slot'}</Text>
      </Pressable>
    </View>
  );
}

function Badge({ label, tone }: { label: string; tone?: 'amber' }) {
  return (
    <View style={[styles.badge, tone === 'amber' && { backgroundColor: '#fef3c7' }]}>
      <Text style={[styles.badgeText, tone === 'amber' && { color: '#92400e' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.slate200 },
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  header: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  catIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 9, fontWeight: '800' },
  dist: { fontSize: 10, fontWeight: '700', color: colors.slate500 },
  name: { fontSize: 17, fontWeight: '800', color: colors.slate900 },
  sub: { fontSize: 12, color: colors.slate500 },
  status: { fontSize: 12, fontWeight: '700' },
  sectionLabel: { fontSize: 11, fontWeight: '900', color: colors.slate500, letterSpacing: 0.5 },
  service: { padding: 14, gap: 8, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  serviceFeatured: { borderWidth: 1.5, borderColor: colors.indigoBorder, backgroundColor: colors.indigoSoft },
  featuredTag: { alignSelf: 'flex-start', backgroundColor: colors.indigo, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  featuredText: { fontSize: 9, fontWeight: '900', color: colors.white, letterSpacing: 0.5 },
  serviceTop: { flexDirection: 'row', gap: 10 },
  serviceTitle: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  servicePrice: { fontSize: 15, fontWeight: '900', color: colors.indigoDark },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  badge: { backgroundColor: colors.slate100, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  badgeText: { fontSize: 10, fontWeight: '800', color: colors.slate700 },
  next: { fontSize: 12, fontWeight: '800', color: colors.indigoDark },
  bookBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.indigo },
  bookText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  product: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  productTile: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  productTitle: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  productPrice: { fontSize: 13, fontWeight: '900', color: colors.emeraldDark, marginTop: 2 },
  fee: { fontSize: 10, fontWeight: '500', color: colors.slate500 },
  addBtn: { paddingHorizontal: 12, height: 32, borderRadius: 12, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 11, fontWeight: '800', color: colors.white },
  directions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  directionsText: { fontSize: 13, fontWeight: '800', color: colors.emeraldDark },
});
