import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateOptions, defaultMode, quoteBooking, supportsHome, supportsShop } from '../domain/booking';
import type { Booking, FulfillmentMode, PaymentOption, ServiceOffering, TimeSlot } from '../domain/types';
import { formatKm } from '../lib/geo';
import { api } from '../services';
import { useApp } from '../state/AppProvider';
import { useUserCenter } from '../state/locationStore';
import { colors, radius } from '../theme';
import { formatNaira } from './ui';
import { useKeyboardOffset } from './useKeyboardOffset';

/**
 * The 3-step booking sheet for services and stays. There is no cart here:
 *   1. Package & mode   Visit Shop or Home Service (or nights for a stay)
 *   2. Date & time      available slots only; slots already taken are crossed out
 *   3. Payment          full, 30% deposit or pay at the venue, plus a note, then a QR pass
 */
export function BookingSheet({
  offering,
  onClose,
  onBooked,
}: {
  offering: ServiceOffering | null;
  onClose: () => void;
  onBooked: (b: Booking) => void;
}) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardOffset();
  const { profile, createBooking } = useApp();
  const { areaName } = useUserCenter();

  const [mode, setMode] = useState<FulfillmentMode>('IN_SHOP');
  const [nights, setNights] = useState(1);
  const [dateISO, setDateISO] = useState('');
  const [slot, setSlot] = useState('');
  const [slots, setSlots] = useState<TimeSlot[] | null>(null);
  const [payment, setPayment] = useState<PaymentOption>('FULL');
  const [note, setNote] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);

  const dates = useMemo(() => dateOptions(new Date()), [offering?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fresh form every time a different offering opens.
  useEffect(() => {
    if (!offering) return;
    setMode(defaultMode(offering));
    setNights(1);
    setDateISO(dates[0].iso);
    setSlot('');
    setSlots(null);
    setPayment('FULL');
    setNote('');
    setAddress(areaName);
    setBusy(false);
  }, [offering?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load the slots for the chosen day, and keep the selection valid.
  useEffect(() => {
    if (!offering || !dateISO) return;
    let cancelled = false;
    setSlots(null);
    api
      .getAvailability(offering, dateISO)
      .then((list) => {
        if (cancelled) return;
        setSlots(list);
        setSlot((cur) => (list.some((s) => s.label === cur && s.available) ? cur : list.find((s) => s.available)?.label ?? ''));
      })
      .catch(() => !cancelled && setSlots([]));
    return () => {
      cancelled = true;
    };
  }, [offering, dateISO]);

  if (!offering) return <Modal visible={false} transparent />;

  const o = offering;
  const isStay = o.kind === 'STAY';
  const isLounge = o.categoryId === 'bar_lounges';
  const q = quoteBooking(o, mode, nights, payment);
  const dateLabel = dates.find((d) => d.iso === dateISO)?.label ?? dateISO;
  const wallet = profile?.walletBalance ?? 0;

  const modeText = o.mode === 'BOTH' ? 'In-Shop or Home Service' : o.mode === 'HOME_CALL' ? 'Home Service only' : o.mode === 'IN_SHOP' ? 'In-Shop only' : isLounge ? 'Table reservation' : 'Hotel stay';
  const durationBadge = isStay ? (isLounge ? `Per Table${o.durationMinutes ? ` • ${o.durationMinutes / 60} hrs` : ''}` : 'Per Night') : `${o.durationMinutes ?? 60} mins`;

  const confirmLabel =
    payment === 'VENUE'
      ? `Confirm ${isStay ? 'Reservation' : 'Booking'} (Pay at Venue)`
      : `Confirm & Pay ${formatNaira(q.dueNow)}`;

  const confirm = async () => {
    if (!slot || busy) return;
    if (q.dueNow > wallet) {
      Alert.alert('Insufficient wallet balance', `You need ${formatNaira(q.dueNow)} now but your wallet has ${formatNaira(wallet)}. Choose a smaller deposit or pay at the venue.`);
      return;
    }
    setBusy(true);
    try {
      const b = await createBooking({ offering: o, mode, nights, dateISO, dateLabel, timeSlot: slot, payment, serviceAddress: address.trim() || areaName, note });
      onBooked(b);
    } catch (e) {
      Alert.alert('Could not book', e instanceof Error ? e.message : 'Try again');
      // The slot may have been taken meanwhile: reload the day.
      api.getAvailability(o, dateISO).then(setSlots).catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const payOptions: { key: PaymentOption; title: string; sub: string; due: number }[] = [
    { key: 'FULL', title: 'Full Pay (100%)', sub: 'Pay everything now', due: quoteBooking(o, mode, nights, 'FULL').dueNow },
    { key: 'DEPOSIT', title: `${o.depositPct}% Commitment Deposit`, sub: 'Lock your slot, pay the rest later', due: quoteBooking(o, mode, nights, 'DEPOSIT').dueNow },
    { key: 'VENUE', title: 'Pay at Venue', sub: 'Nothing due now', due: 0 },
  ];

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close booking" />
      <View style={[styles.sheet, { bottom: kb }]}>
        <View style={styles.head}>
          <View style={styles.headIcon}>
            <Ionicons name={isStay ? 'bed-outline' : 'calendar-outline'} size={20} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>{isStay ? 'STAY / VENUE RESERVATION' : 'SERVICE APPOINTMENT'}</Text>
            <Text style={styles.merchant} numberOfLines={1}>{o.merchantName}</Text>
          </View>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={18} color={colors.slate700} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* STEP 1 */}
          <View style={{ gap: 8 }}>
            <View style={styles.stepRow}>
              <Text style={styles.step}>STEP 1 • PACKAGE & MODE</Text>
              <View style={styles.durBadge}><Text style={styles.durText}>{durationBadge}</Text></View>
            </View>
            <View style={styles.pkg}>
              <View style={{ flex: 1 }}>
                <Text style={styles.pkgTitle}>{o.title}</Text>
                <Text style={styles.pkgSub}>{modeText}</Text>
              </View>
              <Text style={styles.pkgPrice}>{formatNaira(o.price)}</Text>
            </View>

            {!isStay ? (
              <View style={styles.modeRow}>
                <ModeButton
                  icon="storefront-outline"
                  title="Visit Shop"
                  sub={`₦0 travel • ${formatKm(o.distanceKm)} away`}
                  active={mode === 'IN_SHOP'}
                  disabled={!supportsShop(o)}
                  onPress={() => setMode('IN_SHOP')}
                />
                <ModeButton
                  icon="home-outline"
                  title="Home Service"
                  sub={supportsHome(o) ? `+${formatNaira(o.homeTravelFee)} travel` : 'Not offered'}
                  active={mode === 'HOME_CALL'}
                  disabled={!supportsHome(o)}
                  onPress={() => setMode('HOME_CALL')}
                />
              </View>
            ) : isLounge ? (
              <View style={styles.info}>
                <Ionicons name="wine-outline" size={16} color={colors.indigo} />
                <Text style={styles.infoText}>Table reserved for you and your guests. Arrive within 15 minutes of your slot.</Text>
              </View>
            ) : (
              <View style={styles.modeRow}>
                {[1, 2].map((n) => (
                  <ModeButton
                    key={n}
                    icon="moon-outline"
                    title={n === 1 ? '1 Night' : '2 Nights (Weekend)'}
                    sub={formatNaira(o.price * n)}
                    active={nights === n}
                    onPress={() => setNights(n)}
                  />
                ))}
              </View>
            )}

            {mode === 'HOME_CALL' ? (
              <View style={{ gap: 4 }}>
                <Text style={styles.fieldLabel}>Service address</Text>
                <TextInput value={address} onChangeText={setAddress} placeholder="House number, street, landmark" placeholderTextColor={colors.slate400} style={styles.input} />
              </View>
            ) : null}
          </View>

          {/* STEP 2 */}
          <View style={{ gap: 8 }}>
            <Text style={styles.step}>{isStay ? 'STEP 2 • DATE & CHECK-IN WINDOW' : 'STEP 2 • DATE & TIME'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {dates.map((d) => {
                const on = d.iso === dateISO;
                return (
                  <Pressable key={d.iso} onPress={() => setDateISO(d.iso)} style={[styles.dateChip, on && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                    <Text style={[styles.dateText, on && { color: colors.white }]}>{d.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {slots == null ? (
              <Text style={styles.hint}>Checking availability…</Text>
            ) : slots.every((s) => !s.available) ? (
              <Text style={styles.hint}>Fully booked on this day. Try another date.</Text>
            ) : null}
            <View style={styles.slotGrid}>
              {(slots ?? []).map((s) => {
                const on = s.label === slot;
                return (
                  <Pressable
                    key={s.label}
                    disabled={!s.available}
                    onPress={() => setSlot(s.label)}
                    style={[styles.slot, on && styles.chipOn, !s.available && styles.slotOff]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: !s.available }}
                    accessibilityLabel={`${s.label}${s.available ? '' : ', already booked'}`}
                  >
                    <Text style={[styles.slotText, on && { color: colors.white }, !s.available && { textDecorationLine: 'line-through', color: colors.slate400 }]}>{s.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* STEP 3 */}
          <View style={{ gap: 8 }}>
            <Text style={styles.step}>STEP 3 • PAYMENT OPTION</Text>
            {payOptions.map((opt) => {
              const on = payment === opt.key;
              return (
                <Pressable key={opt.key} onPress={() => setPayment(opt.key)} style={[styles.pay, on && styles.payOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.indigo : colors.slate400} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payTitle}>{opt.title}</Text>
                    <Text style={styles.paySub}>{opt.sub}</Text>
                  </View>
                  <Text style={[styles.payDue, on && { color: colors.indigoDark }]}>{opt.due === 0 ? '₦0' : formatNaira(opt.due)}</Text>
                </Pressable>
              );
            })}
            <Text style={styles.fieldLabel}>Special instructions (optional)</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={isStay ? 'e.g. late check-in, extra bed' : 'e.g. allergic to certain products, call on arrival'}
              placeholderTextColor={colors.slate400}
              style={[styles.input, { minHeight: 56, textAlignVertical: 'top' }]}
              multiline
            />
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: kb > 0 ? 12 : 12 + insets.bottom }]}>
          <View style={styles.totalRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.breakdown} numberOfLines={1}>{q.breakdown}</Text>
              <Text style={styles.walletText}>Wallet {formatNaira(wallet)}</Text>
            </View>
            <Text style={styles.total}>{formatNaira(q.total)}</Text>
          </View>
          <Pressable
            onPress={confirm}
            disabled={!slot || busy}
            style={[styles.confirm, (!slot || busy) && { opacity: 0.5 }]}
            accessibilityRole="button"
            accessibilityLabel={confirmLabel}
          >
            <Ionicons name="calendar-number-outline" size={18} color={colors.white} />
            <Text style={styles.confirmText}>{!slot ? 'Pick a time slot' : confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function ModeButton({
  icon,
  title,
  sub,
  active,
  disabled,
  onPress,
}: {
  icon: 'storefront-outline' | 'home-outline' | 'moon-outline';
  title: string;
  sub: string;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.mode, active && styles.modeOn, disabled && { opacity: 0.4 }]}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled: !!disabled }}
    >
      <Ionicons name={icon} size={18} color={active ? colors.indigoDark : colors.slate500} />
      <Text style={[styles.modeTitle, active && { color: colors.indigoDark }]}>{title}</Text>
      <Text style={styles.modeSub}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.55)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, maxHeight: '92%', backgroundColor: colors.white,
    borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, overflow: 'hidden',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  headIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.indigo, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontSize: 10, fontWeight: '800', color: colors.indigo, letterSpacing: 0.6 },
  merchant: { fontSize: 15, fontWeight: '800', color: colors.slate900, marginTop: 1 },
  close: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { fontSize: 11, fontWeight: '900', color: colors.slate500, letterSpacing: 0.5 },
  durBadge: { backgroundColor: colors.indigoSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  durText: { fontSize: 10, fontWeight: '800', color: colors.indigoDark },
  pkg: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.slate200 },
  pkgTitle: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  pkgSub: { fontSize: 11, color: colors.slate500, marginTop: 2 },
  pkgPrice: { fontSize: 15, fontWeight: '900', color: colors.indigoDark },
  modeRow: { flexDirection: 'row', gap: 8 },
  mode: { flex: 1, alignItems: 'center', gap: 3, padding: 10, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.slate200 },
  modeOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
  modeTitle: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  modeSub: { fontSize: 10, color: colors.slate500, textAlign: 'center' },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.indigoSoft },
  infoText: { flex: 1, fontSize: 12, color: colors.indigoDark, lineHeight: 17 },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: colors.slate700 },
  input: { backgroundColor: colors.slate100, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: colors.slate900 },
  dateChip: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  dateText: { fontSize: 12, fontWeight: '800', color: colors.slate700 },
  hint: { fontSize: 12, color: colors.slate500 },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: { minWidth: '30%', flexGrow: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200, alignItems: 'center' },
  slotOff: { backgroundColor: colors.slate100, borderColor: colors.slate100 },
  slotText: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.slate200 },
  payOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
  payTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  paySub: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  payDue: { fontSize: 13, fontWeight: '900', color: colors.slate700 },
  footer: { paddingHorizontal: 16, paddingTop: 12, gap: 10, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.slate200 },
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  breakdown: { fontSize: 11, fontWeight: '700', color: colors.slate500 },
  walletText: { fontSize: 10, color: colors.slate400, marginTop: 1 },
  total: { fontSize: 18, fontWeight: '900', color: colors.slate900 },
  confirm: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 16, backgroundColor: colors.indigo },
  confirmText: { color: colors.white, fontSize: 14, fontWeight: '800' },
});
