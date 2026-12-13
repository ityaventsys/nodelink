import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import { Button } from './ui';

/** The "i" button: what the pins mean and how preferences drive the map. */
export function MapLegendModal({ visible, onClose, onEditPreferences }: { visible: boolean; onClose: () => void; onEditPreferences: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View pointerEvents="box-none" style={styles.center}>
        <View style={styles.card}>
          <View style={styles.head}>
            <Text style={styles.title}>Map Pin & Booking Guide</Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={18} color={colors.slate700} />
            </Pressable>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.sample, { backgroundColor: colors.emerald }]}>
              <View style={[styles.sampleDot, { backgroundColor: '#a7f3d0' }]} />
              <Text style={styles.sampleText}>₦21,500</Text>
            </View>
            <Text style={styles.body}>
              <Text style={{ fontWeight: '800', color: colors.emeraldDark }}>Emerald (Tier 1A): </Text>
              products you buy. Add to cart and a hub rider delivers.
            </Text>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.sample, { backgroundColor: colors.indigo }]}>
              <View style={[styles.sampleDot, { backgroundColor: '#c7d2fe' }]} />
              <Text style={styles.sampleText}>Book • ₦5,000</Text>
            </View>
            <Text style={styles.body}>
              <Text style={{ fontWeight: '800', color: colors.indigoDark }}>Indigo (Tier 1B): </Text>
              services and stays you book into a time slot, in-shop or home service. No cart; you get a QR pass.
            </Text>
          </View>

          <View style={styles.legendRow}>
            <View style={[styles.sample, { backgroundColor: '#334155' }]}>
              <View style={[styles.sampleDot, { backgroundColor: '#fbbf24' }]} />
              <Text style={styles.sampleText}>Gas</Text>
            </View>
            <Text style={styles.body}>
              <Text style={{ fontWeight: '800', color: '#b45309' }}>Slate (Tier 2): </Text>
              landmarks and local venues where you can get directions or send a rider pickup.
            </Text>
          </View>

          <Text style={styles.body}>
            <Text style={{ fontWeight: '800', color: colors.slate900 }}>Preferences: </Text>
            toggle categories any time to update the pins, the pills under the search bar and the places list immediately. Your live GPS (or a mock location) sets every distance and travel fee.
          </Text>

          <Button label="Edit My Preferences" onPress={onEditPreferences} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,6,23,0.6)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 360, backgroundColor: colors.white, borderRadius: 24, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.slate900 },
  close: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sample: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 2, borderColor: colors.white, elevation: 2 },
  sampleDot: { width: 6, height: 6, borderRadius: 3 },
  sampleText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  body: { flex: 1, fontSize: 13, color: colors.slate700, lineHeight: 19 },
});
