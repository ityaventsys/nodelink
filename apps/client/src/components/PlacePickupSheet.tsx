import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Place } from '../domain/types';
import { getCategory } from '../mock/categories';
import { PLACE_PICKUP_FEE } from '../domain/pricing';
import { useApp } from '../state/AppProvider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from './useKeyboardOffset';
import { colors, radius } from '../theme';
import { Button, formatNaira } from './ui';

const defaultInstruction = (p: Place) => `Collect from ${p.name} (${getCategory(p.categoryId).label.toLowerCase()}): describe what to buy or pick up`;

/** Tier 2: dispatch a hub rider to an un-onboarded Google Places business. */
export function PlacePickupSheet({
  place,
  onClose,
  onDispatched,
}: {
  place: Place | null;
  onClose: () => void;
  onDispatched: () => void;
}) {
  const { requestPlacePickup } = useApp();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOffset();
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (place) setInstruction(defaultInstruction(place));
  }, [place]);

  const dispatch = async () => {
    if (!place) return;
    setBusy(true);
    try {
      const order = await requestPlacePickup(place, instruction);
      onClose();
      onDispatched();
      Alert.alert('Rider assigned', `Order #${order.id}: a hub rider is heading to ${place.name}.`);
    } catch (e) {
      Alert.alert('Could not dispatch rider', e instanceof Error ? e.message : 'Try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={!!place} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { bottom: kb, paddingBottom: kb > 0 ? 16 : 16 + insets.bottom }]}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>TIER 2 GOOGLE PLACES DISPATCH</Text>
            <Text style={styles.title}>{place?.name}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={18} color={colors.slate700} />
          </Pressable>
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            This business is listed via <Text style={{ fontWeight: '800' }}>Google Places</Text> and doesn't have an in-app catalog yet. A NodeLink hub
            rider will go there to pick up or pay on your behalf.
          </Text>
        </View>

        <Text style={styles.label}>Pickup Venue (Google Verified)</Text>
        <Text style={styles.readonly} numberOfLines={1}>{place ? `${place.name} — ${place.address}` : ''}</Text>

        <Text style={styles.label}>What should the rider collect / buy?</Text>
        <TextInput value={instruction} onChangeText={setInstruction} style={styles.input} />

        <Button
          label={`Dispatch Hub Rider (${formatNaira(PLACE_PICKUP_FEE)})`}
          icon="bicycle-outline"
          variant="dark"
          onPress={dispatch}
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
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: 16, paddingBottom: 28,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  kicker: { fontSize: 10, fontWeight: '800', color: colors.slate500, letterSpacing: 0.4 },
  title: { fontSize: 16, fontWeight: '800', color: colors.slate900, marginTop: 2 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  notice: { backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amberBorder, borderRadius: 14, padding: 12, marginTop: 12 },
  noticeText: { fontSize: 12, color: '#78350f', lineHeight: 18 },
  label: { fontSize: 12, fontWeight: '700', color: colors.slate700, marginTop: 14, marginBottom: 6 },
  readonly: { backgroundColor: colors.slate100, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 13, fontWeight: '700', color: colors.slate900 },
  input: { borderWidth: 1, borderColor: colors.slate200, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 13, color: colors.slate900 },
});
