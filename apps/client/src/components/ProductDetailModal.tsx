import { Ionicons } from '@expo/vector-icons';
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Product } from '../domain/types';
import { useAddToCart } from '../state/useAddToCart';
import { colors, radius } from '../theme';
import { CartConflictOverlay } from './CartConflictOverlay';
import { Button, Card, Chip, formatNaira } from './ui';

/**
 * Full-screen product detail: view more, contact the seller (call / WhatsApp),
 * then add to cart. Rendered as a Modal so it keeps cart state and works from any entry
 * point (catalog list, search results, map peek, Top Picks cards).
 */
export function ProductDetailModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const addToCart = useAddToCart();

  const noNumber = () =>
    Alert.alert(
      'No contact number yet',
      'This sample seller has no phone number. Set EXPO_PUBLIC_DEMO_SELLER_PHONE in .env to your own number to try Call and WhatsApp.',
    );

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open', 'No app on this device can handle that action.');
    }
  };

  const call = () => {
    if (!product?.sellerPhone) return noNumber();
    open(`tel:+${product.sellerPhone.replace(/\D/g, '')}`);
  };

  const whatsapp = () => {
    if (!product?.sellerPhone) return noNumber();
    const text = `Hi ${product.merchantName}, is the ${product.title} (${formatNaira(product.price)}) still available? I found it on NodeLink.`;
    open(`https://wa.me/${product.sellerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`);
  };

  const add = () => {
    if (!product) return;
    if (addToCart(product) === 'added') onClose();
  };

  return (
    <Modal visible={!!product} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      {product ? (
        <View style={styles.root}>
          <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={onClose} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={20} color={colors.slate900} />
            </Pressable>
            <Text style={styles.topTitle}>Product details</Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 14 }}>
            <View style={[styles.hero, { backgroundColor: product.accent }]}>
              <Ionicons name={product.icon as never} size={64} color={colors.white} />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.title}>{product.title}</Text>
              <Text style={styles.price}>{formatNaira(product.price)}</Text>
              <View style={styles.chips}>
                <Chip label={product.stock} />
                <Chip label={product.lastActive} tone="plain" />
                <Chip label="Tier 1 • Verified merchant" />
              </View>
            </View>

            <Card style={{ gap: 6 }}>
              <Text style={styles.cardTitle}>NodeLink delivery</Text>
              <Row icon="bicycle-outline" text={`${formatNaira(product.deliveryFee)} hub rider fee`} />
              <Row icon="time-outline" text={`Arrives in about ${product.etaMins} mins`} />
              <Row icon="navigate-outline" text={`${product.routeKm} km from shop to your default address`} />
            </Card>

            <Card style={{ gap: 6 }}>
              <Text style={styles.cardTitle}>About this item</Text>
              <Text style={styles.body}>{product.description}</Text>
              {product.specs.map((s) => (
                <View key={s} style={styles.specRow}>
                  <View style={styles.dot} />
                  <Text style={styles.spec}>{s}</Text>
                </View>
              ))}
            </Card>

            <Card style={{ gap: 10 }}>
              <View style={styles.sellerTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{product.merchantName.charAt(0)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sellerName}>{product.merchantName}</Text>
                  <Text style={styles.sellerSub}>{product.merchantArea} • {product.distanceKm} km away</Text>
                </View>
              </View>
              <Text style={styles.hint}>Ask about availability, colours or a price before you add to cart.</Text>
              <View style={styles.contactRow}>
                <Button label="Call seller" icon="call-outline" variant="soft" onPress={call} style={{ flex: 1 }} />
                <Button label="WhatsApp" icon="logo-whatsapp" variant="soft" onPress={whatsapp} style={{ flex: 1 }} />
              </View>
            </Card>
          </ScrollView>

          <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
            <View>
              <Text style={styles.barLabel}>Price</Text>
              <Text style={styles.barPrice}>{formatNaira(product.price)}</Text>
            </View>
            <Button label="Add to Cart" icon="add" onPress={add} style={{ flex: 1 }} />
          </View>

          <CartConflictOverlay />
        </View>
      ) : null}
    </Modal>
  );
}

function Row({ icon, text }: { icon: 'bicycle-outline' | 'time-outline' | 'navigate-outline'; text: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={15} color={colors.emeraldDark} />
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingBottom: 10, backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.slate200,
  },
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  hero: { height: 190, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: colors.slate900, lineHeight: 24 },
  price: { fontSize: 22, fontWeight: '900', color: colors.emeraldDark },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900, marginBottom: 2 },
  body: { fontSize: 13, color: colors.slate700, lineHeight: 19, flexShrink: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  specRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.emerald },
  spec: { fontSize: 13, color: colors.slate700 },
  sellerTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.slate900, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#34d399', fontSize: 16, fontWeight: '900' },
  sellerName: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  sellerSub: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  hint: { fontSize: 12, color: colors.slate500 },
  contactRow: { flexDirection: 'row', gap: 8 },
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.slate200,
  },
  barLabel: { fontSize: 10, color: colors.slate500, fontWeight: '700' },
  barPrice: { fontSize: 17, fontWeight: '900', color: colors.slate900 },
});
