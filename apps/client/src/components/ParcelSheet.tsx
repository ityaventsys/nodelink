import { useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ParcelTier } from '../domain/types';
import { useApp } from '../state/AppProvider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from './useKeyboardOffset';
import { colors, radius } from '../theme';
import { Button, formatNaira } from './ui';

const TIERS: ParcelTier[] = [
  { label: 'Small Pouch', fare: 1200 },
  { label: 'Medium Box', fare: 1800 },
  { label: 'Heavy Item', fare: 2500 },
];

export function ParcelSheet({ visible, onClose, onBooked }: { visible: boolean; onClose: () => void; onBooked: () => void }) {
  const { createParcel } = useApp();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOffset();
  const [pickup, setPickup] = useState('');
  const [dropoff, setDropoff] = useState('');
  const [tier, setTier] = useState<ParcelTier>(TIERS[0]);
  const [busy, setBusy] = useState(false);

  const book = async () => {
    setBusy(true);
    try {
      if (!dropoff.trim()) {
        Alert.alert('Where to?', 'Enter a drop-off location for the parcel.');
        return;
      }
      const order = await createParcel(pickup.trim() || 'My current location', dropoff.trim(), tier);
      onClose();
      onBooked();
      Alert.alert('Rider assigned', `Order #${order.id} is on its way to pickup.`);
    } catch (e) {
      Alert.alert('Could not book parcel', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { bottom: kb, paddingBottom: kb > 0 ? 16 : 16 + insets.bottom }]}>
        <Text style={styles.title}>Send a Package</Text>
        <Text style={styles.sub}>Point-to-point vetted hub rider dispatch</Text>

        <Text style={styles.label}>PICKUP LOCATION</Text>
        <TextInput value={pickup} onChangeText={setPickup} style={styles.input} placeholder="My current location" placeholderTextColor={colors.slate400} />
        <Text style={styles.label}>DROP-OFF DESTINATION</Text>
        <TextInput value={dropoff} onChangeText={setDropoff} style={styles.input} placeholder="Where to? (street, estate or landmark)" placeholderTextColor={colors.slate400} />

        <Text style={styles.label}>PACKAGE TIER & GUARANTEED FARE</Text>
        <View style={styles.tiers}>
          {TIERS.map((t) => {
            const active = t.label === tier.label;
            return (
              <Pressable
                key={t.label}
                onPress={() => setTier(t)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[styles.tier, active && styles.tierActive]}
              >
                <Text style={styles.tierName}>{t.label.split(' ')[0]}</Text>
                <Text style={[styles.tierFare, active && { color: colors.emeraldDark }]}>{formatNaira(t.fare)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Button
          label={`Confirm & Dispatch Rider (${formatNaira(tier.fare)})`}
          icon="bicycle-outline"
          variant="dark"
          onPress={book}
          disabled={busy}
          style={{ marginTop: 14 }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    padding: 16, paddingBottom: 28,
  },
  title: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  sub: { fontSize: 11, color: colors.slate500, marginBottom: 10 },
  label: { fontSize: 10, fontWeight: '800', color: colors.slate500, marginTop: 8, marginBottom: 4 },
  input: { backgroundColor: colors.slate100, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, fontWeight: '600', color: colors.slate900 },
  tiers: { flexDirection: 'row', gap: 8 },
  tier: { flex: 1, borderWidth: 1, borderColor: colors.slate200, borderRadius: 12, padding: 10, backgroundColor: colors.white },
  tierActive: { borderWidth: 2, borderColor: colors.emerald, backgroundColor: colors.emeraldSoft },
  tierName: { fontSize: 11, fontWeight: '800', color: colors.slate900 },
  tierFare: { fontSize: 13, fontWeight: '900', color: colors.slate700, marginTop: 2 },
});
