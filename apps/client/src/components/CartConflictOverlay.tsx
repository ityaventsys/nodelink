import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { colors } from '../theme';
import { Button } from './ui';

/**
 * "Start a new cart?" dialog. Rendered as an in-screen overlay (not a Modal) so it
 * can also sit on top of the AI Co-Pilot sheet, which is itself a Modal.
 * Mount it once per surface that can add to cart (Explore root + CoPilotSheet).
 */
export function CartConflictOverlay() {
  const { pendingConflict, cart, resolveConflict } = useApp();
  if (!pendingConflict) return null;

  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <View style={styles.card}>
        <View style={styles.icon}>
          <Ionicons name="bag-handle-outline" size={20} color={colors.amber} />
        </View>
        <Text style={styles.title}>Start a new cart?</Text>
        <Text style={styles.body}>
          Your cart already contains items from <Text style={styles.bold}>{cart?.merchantName}</Text>. Start a new cart for{' '}
          <Text style={styles.bold}>{pendingConflict.merchantName}</Text> so one hub rider can complete your pickup smoothly?
        </Text>
        <Button
          label={`Start New Cart for ${pendingConflict.merchantName}`}
          onPress={() => resolveConflict(true)}
          style={{ backgroundColor: colors.emeraldDark }}
        />
        <Button label="Keep Current Cart" variant="soft" onPress={() => resolveConflict(false)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 100,
    elevation: 100,
  },
  card: { width: '100%', backgroundColor: colors.white, borderRadius: 24, padding: 18, gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#fef3c7', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: colors.slate900, marginTop: 2 },
  body: { fontSize: 13, color: colors.slate500, lineHeight: 20, marginBottom: 4 },
  bold: { fontWeight: '800', color: colors.slate900 },
});
