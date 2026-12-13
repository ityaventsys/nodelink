import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { modeLabel } from '../domain/booking';
import type { Booking } from '../domain/types';
import { useApp } from '../state/AppProvider';
import { colors } from '../theme';
import { formatNaira } from './ui';

/** Mounted once in the tabs layout so the pass can open from any tab (Orders, My Business, right after booking). */
export function QrPassHost() {
  const { qrBooking, openQr } = useApp();
  return <QrPassModal booking={qrBooking} onClose={() => openQr(null)} />;
}

/**
 * The check-in pass for a booking or stay. The grid is a placeholder graphic generated from the booking
 * code (so it is stable per booking but NOT scannable). The real pass swaps this for a QR encoding the
 * code once react-native-qrcode-svg is added in the Supabase phase.
 */
export function QrPassModal({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  if (!booking) return <Modal visible={false} transparent />;
  const b = booking;
  const balance = b.total - b.paidNow;
  const where = b.mode === 'HOME_CALL' ? 'Show this to the specialist when they arrive.' : b.kind === 'STAY' ? 'Show this at reception or the host stand to check in.' : 'Show this at the shop to check in.';

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close pass" />
      <View pointerEvents="box-none" style={styles.center}>
        <View style={styles.card}>
          <View style={styles.top}>
            <View style={styles.verified}>
              <Ionicons name="shield-checkmark" size={13} color="#065f46" />
              <Text style={styles.verifiedText}>Verified Pass</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={18} color={colors.slate700} />
            </Pressable>
          </View>

          <Text style={styles.merchant}>{b.merchantName}</Text>
          <Text style={styles.service}>{b.serviceTitle}</Text>
          <Text style={styles.slot}>
            {b.dateLabel} • {b.timeSlot} ({modeLabel(b.mode)}){b.kind === 'STAY' && b.nights > 1 ? ` • ${b.nights} nights` : ''}
          </Text>

          <View style={styles.qrWrap}>
            <PseudoQr seed={b.code} />
          </View>
          <Text style={styles.code}>{b.code}</Text>

          <View style={styles.payRow}>
            <Text style={styles.payLabel}>{b.paymentLabel}</Text>
            <Text style={styles.payAmt}>{balance > 0 ? `${formatNaira(balance)} due at ${b.mode === 'HOME_CALL' ? 'service' : 'venue'}` : 'Fully paid'}</Text>
          </View>
          <Text style={styles.hint}>{where}</Text>
        </View>
      </View>
    </Modal>
  );
}

const N = 21;

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function PseudoQr({ seed, size = 168 }: { seed: string; size?: number }) {
  const rows = useMemo(() => {
    let a = hash(seed);
    const rnd = () => {
      a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
      return a / 4294967296;
    };
    const inFinder = (r: number, c: number) => {
      // Three finder squares (top-left, top-right, bottom-left), like a real QR code.
      const fr = r < 7 ? r : r >= N - 7 ? r - (N - 7) : -1;
      const fc = c < 7 ? c : c >= N - 7 ? c - (N - 7) : -1;
      if (fr < 0 || fc < 0) return null;
      if (r >= N - 7 && c >= N - 7) return null;
      const edge = fr === 0 || fr === 6 || fc === 0 || fc === 6;
      const core = fr >= 2 && fr <= 4 && fc >= 2 && fc <= 4;
      return edge || core;
    };
    return Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => {
        const f = inFinder(r, c);
        if (f !== null) return f;
        // quiet ring around finder squares
        if ((r === 7 || c === 7 || r === N - 8 || c === N - 8) && ((r < 8 && c < 8) || (r < 8 && c >= N - 8) || (r >= N - 8 && c < 8))) return false;
        return rnd() > 0.52;
      }),
    );
  }, [seed]);
  const cell = size / N;
  return (
    <View style={{ width: size, height: size, backgroundColor: colors.white }}>
      {rows.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row', height: cell }}>
          {row.map((on, c) => (
            <View key={c} style={{ width: cell, height: cell, backgroundColor: on ? colors.slate900 : colors.white }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,6,23,0.7)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 340, backgroundColor: colors.white, borderRadius: 26, padding: 18, alignItems: 'center' },
  top: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#d1fae5', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  verifiedText: { fontSize: 11, fontWeight: '800', color: '#065f46' },
  close: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  merchant: { fontSize: 16, fontWeight: '800', color: colors.slate900, textAlign: 'center' },
  service: { fontSize: 13, color: colors.slate700, textAlign: 'center', marginTop: 2 },
  slot: { fontSize: 12, fontWeight: '700', color: colors.indigoDark, textAlign: 'center', marginTop: 4 },
  qrWrap: { marginTop: 14, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.slate200, backgroundColor: colors.white },
  code: { marginTop: 10, fontSize: 20, fontWeight: '800', color: colors.slate900, letterSpacing: 2, fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }) },
  payRow: { marginTop: 12, width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: colors.bg },
  payLabel: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  payAmt: { fontSize: 11, fontWeight: '700', color: colors.slate500 },
  hint: { marginTop: 10, fontSize: 11, color: colors.slate500, textAlign: 'center', lineHeight: 16 },
});
