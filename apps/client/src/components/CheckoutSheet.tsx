import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUserCenter } from '../state/locationStore';
import { useKeyboardOffset } from './useKeyboardOffset';
import { colors, radius } from '../theme';
import { Button, Chip, formatNaira } from './ui';

export function CheckoutSheet({ visible, onClose, onPlaced }: { visible: boolean; onClose: () => void; onPlaced: () => void }) {
  const { cart, cartTotals, changeQty, placeOrder, profile } = useApp();
  const insets = useSafeAreaInsets();
  const { areaName } = useUserCenter();
  const kb = useKeyboardOffset();
  const [note, setNote] = useState('Call on arrival at main security gate');
  const [busy, setBusy] = useState(false);

  // Close automatically if the last item is removed.
  useEffect(() => {
    if (visible && !cart) onClose();
  }, [visible, cart, onClose]);

  const pay = async () => {
    setBusy(true);
    try {
      await placeOrder(note);
      onClose();
      onPlaced();
    } catch (e) {
      Alert.alert('Payment failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible && !!cart} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close checkout" />
      <View style={[styles.sheet, { bottom: kb }]}>
        {cart ? (
          <>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Smart Cart Checkout</Text>
                <Text style={styles.merchant}>{cart.merchantName}</Text>
              </View>
              <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
                <Ionicons name="close" size={18} color={colors.slate700} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 16 + (kb > 0 ? 0 : insets.bottom), gap: 12 }} keyboardShouldPersistTaps="handled">
              <View style={styles.route}>
                <View style={styles.routeTop}>
                  <Text style={styles.label}>HUB-TO-BUYER ROUTE</Text>
                  <Chip label={`Arrives in ~${cart.etaMins} mins`} />
                </View>
                <View style={styles.stop}>
                  <View style={[styles.dot, { backgroundColor: colors.slate900 }]} />
                  <Text style={styles.stopText}>Pickup: <Text style={styles.bold}>{cart.pickupAddress}</Text></Text>
                </View>
                <View style={styles.stop}>
                  <View style={[styles.dot, { backgroundColor: colors.emerald }]} />
                  <Text style={styles.stopText}>
                    Drop-off: <Text style={styles.bold}>{areaName ?? profile?.shortAddress ?? 'Your location'} ({cart.routeKm} km)</Text>
                  </Text>
                </View>
              </View>

              {cart.lines.map((l) => (
                <View key={l.product.id} style={styles.line}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineTitle} numberOfLines={2}>{l.product.title}</Text>
                    <Text style={styles.linePrice}>{formatNaira(l.product.price)}</Text>
                  </View>
                  <View style={styles.stepper}>
                    <Pressable onPress={() => changeQty(l.product.id, -1)} hitSlop={8} accessibilityLabel="Decrease quantity">
                      <Text style={styles.stepBtn}>−</Text>
                    </Pressable>
                    <Text style={styles.qty}>{l.qty}</Text>
                    <Pressable onPress={() => changeQty(l.product.id, 1)} hitSlop={8} accessibilityLabel="Increase quantity">
                      <Text style={[styles.stepBtn, { color: colors.emerald }]}>+</Text>
                    </Pressable>
                  </View>
                </View>
              ))}

              <View>
                <Text style={styles.label}>DELIVERY NOTE FOR RIDER</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="e.g. Call on arrival at main security gate"
                  placeholderTextColor={colors.slate400}
                  style={styles.input}
                />
              </View>

              <View style={styles.totals}>
                <Row label="Items Subtotal" value={formatNaira(cartTotals.subtotal)} />
                <Row label="Geo-Calculated Hub Delivery Fee" value={formatNaira(cartTotals.deliveryFee)} green />
                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total Payable</Text>
                  <Text style={styles.totalValue}>{formatNaira(cartTotals.total)}</Text>
                </View>
              </View>

              <Button label="Pay & Dispatch Order" icon="bicycle-outline" onPress={pay} disabled={busy} />
            </ScrollView>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

function Row({ label, value, green }: { label: string; value: string; green?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, green && { color: colors.emeraldDark }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '86%',
    backgroundColor: colors.white, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
  },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  title: { fontSize: 16, fontWeight: '800', color: colors.slate900 },
  merchant: { fontSize: 12, fontWeight: '700', color: colors.emeraldDark, marginTop: 2 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  route: { backgroundColor: colors.bg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate200, padding: 12, gap: 8 },
  routeTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 10, fontWeight: '800', color: colors.slate500, letterSpacing: 0.4, marginBottom: 4 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stopText: { fontSize: 13, color: colors.slate700, flex: 1 },
  bold: { fontWeight: '800', color: colors.slate900 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate200 },
  lineTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  linePrice: { fontSize: 13, fontWeight: '800', color: colors.emeraldDark, marginTop: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.slate100, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  stepBtn: { fontSize: 18, fontWeight: '800', color: colors.slate700 },
  qty: { fontSize: 14, fontWeight: '800', color: colors.slate900, minWidth: 14, textAlign: 'center' },
  input: { backgroundColor: colors.slate100, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 13, color: colors.slate900 },
  totals: { gap: 6, borderTopWidth: 1, borderTopColor: colors.slate200, paddingTop: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  rowLabel: { fontSize: 12, color: colors.slate500 },
  rowValue: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  totalLabel: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  totalValue: { fontSize: 17, fontWeight: '900', color: colors.slate900 },
});
