import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Chip, EmptyState, ScreenHeader, Button, formatNaira } from '../components/ui';
import { modeLabel } from '../domain/booking';
import type { Booking, Order } from '../domain/types';
import { useApp } from '../state/AppProvider';
import { colors } from '../theme';

function OrderCard({ order, onAcceptInBizMode }: { order: Order; onAcceptInBizMode?: () => void }) {
  const pending = order.status === 'PENDING_MERCHANT_CONFIRMATION';
  return (
    <Card style={pending ? { borderColor: colors.amberBorder } : undefined}>
      <View style={styles.topRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.idRow}>
            <Text style={styles.id}>#{order.id}</Text>
            <Chip
              tone={pending ? 'amber' : 'green'}
              label={pending ? 'Awaiting Store Confirmation' : order.type === 'DIRECT_DELIVERY' ? 'Parcel Rider En Route' : 'Hub Rider En Route'}
            />
          </View>
          <Text style={styles.title}>{order.title}</Text>
          <Text style={styles.sub}>{order.subtitle}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.amount}>{formatNaira(order.amount)}</Text>
          <Text style={styles.time}>{order.timeLabel}</Text>
        </View>
      </View>

      {pending ? (
        <View style={styles.pendingBox}>
          <Text style={styles.pendingText}>Seller verifying stock before rider pickup</Text>
          {onAcceptInBizMode ? <Button label="Accept in Biz Mode →" variant="dark" compact onPress={onAcceptInBizMode} /> : null}
        </View>
      ) : order.rider ? (
        <View style={styles.riderBox}>
          <View style={styles.riderRow}>
            <View style={styles.riderAvatar}><Ionicons name="bicycle" size={16} color="#34d399" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.riderName}>{order.rider.name} • {order.rider.plate}</Text>
              <Text style={styles.riderEta}>{order.rider.etaLabel}</Text>
            </View>
            <View style={styles.callBtn} accessibilityLabel={`Call ${order.rider.name}`}>
              <Ionicons
                name="call"
                size={15}
                color={colors.white}
                onPress={() => Alert.alert('Calling rider', `Stub: would dial ${order.rider?.name}.`)}
              />
            </View>
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${order.rider.progress}%` }]} /></View>
        </View>
      ) : null}
    </Card>
  );
}

/** A reservation: date, slot, how it is delivered, what was paid, and the QR pass in one tap. */
function BookingCard({ booking, onPass }: { booking: Booking; onPass: () => void }) {
  const balance = booking.total - booking.paidNow;
  const home = booking.mode === 'HOME_CALL';
  return (
    <Card style={styles.bookingCard}>
      <View style={styles.idRow}>
        <Text style={styles.id}>#{booking.code}</Text>
        <Chip label={booking.status === 'CONFIRMED' ? 'Confirmed' : booking.status.replace(/_/g, ' ').toLowerCase()} tone="green" />
        <View style={[styles.modeBadge, home && { backgroundColor: '#fef3c7' }]}>
          <Ionicons name={home ? 'home-outline' : booking.kind === 'STAY' ? 'bed-outline' : 'storefront-outline'} size={11} color={home ? '#92400e' : colors.indigoDark} />
          <Text style={[styles.modeBadgeText, home && { color: '#92400e' }]}>{modeLabel(booking.mode)}</Text>
        </View>
      </View>
      <Text style={styles.title}>{booking.serviceTitle}</Text>
      <Text style={styles.sub}>{booking.merchantName}</Text>
      <View style={styles.slotRow}>
        <Ionicons name="calendar-outline" size={14} color={colors.indigo} />
        <Text style={styles.slotText}>
          {booking.dateLabel} • {booking.timeSlot}
          {booking.kind === 'STAY' && booking.nights > 1 ? ` • ${booking.nights} nights` : ''}
        </Text>
      </View>
      {home ? <Text style={styles.addr} numberOfLines={1}>Service at: {booking.serviceAddress}</Text> : null}
      <View style={styles.payLine}>
        <View style={{ flex: 1 }}>
          <Text style={styles.amount}>{formatNaira(booking.total)}</Text>
          <Text style={styles.payStatus}>{booking.paymentLabel}{balance > 0 ? ` • ${formatNaira(balance)} due ${home ? 'at service' : 'at venue'}` : ''}</Text>
        </View>
        <Button label="QR Pass" icon="qr-code-outline" compact onPress={onPass} style={{ backgroundColor: colors.indigo }} />
      </View>
    </Card>
  );
}

export default function OrdersScreen({ onAcceptInBizMode }: { onAcceptInBizMode?: () => void }) {
  const { orders, bookings, refreshOrders, refreshBookings, ordersSegment, setOrdersSegment, openQr } = useApp();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshOrders(), refreshBookings()]);
    } finally {
      setRefreshing(false);
    }
  }, [refreshOrders, refreshBookings]);

  const showBookings = ordersSegment === 'BOOKINGS';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScreenHeader
        title={showBookings ? 'Bookings & Stays' : 'Orders & Live Tracking'}
        subtitle={showBookings ? 'Appointments, home services and reservations' : 'Storefront checkouts, parcels & rider pickups'}
      />
      <View style={styles.segment}>
        {([
          { key: 'BOOKINGS', label: 'Bookings & Stays', count: bookings.length },
          { key: 'DELIVERIES', label: 'Deliveries', count: orders.length },
        ] as const).map((t) => {
          const on = ordersSegment === t.key;
          return (
            <Pressable key={t.key} onPress={() => setOrdersSegment(t.key)} style={[styles.segBtn, on && styles.segOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Text style={[styles.segText, on && styles.segTextOn]}>{t.label}</Text>
              <View style={[styles.count, on && { backgroundColor: colors.slate900 }]}>
                <Text style={[styles.countText, on && { color: colors.white }]}>{t.count}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {showBookings ? (
        <FlatList
          data={bookings}
          keyExtractor={(b) => b.code}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => <BookingCard booking={item} onPass={() => openQr(item)} />}
          ListEmptyComponent={<EmptyState text="No bookings yet. Book a service or stay from Explore (indigo pins)." />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          renderItem={({ item }) => <OrderCard order={item} onAcceptInBizMode={onAcceptInBizMode} />}
          ListEmptyComponent={<EmptyState text="No deliveries yet. Add something to your cart from Explore." />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  segment: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.slate200 },
  segOn: { backgroundColor: colors.indigoSoft, borderColor: colors.indigo },
  segText: { fontSize: 12, fontWeight: '800', color: colors.slate500 },
  segTextOn: { color: colors.indigoDark },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: 10, fontWeight: '900', color: colors.slate700 },
  bookingCard: { gap: 6 },
  modeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.indigoSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  modeBadgeText: { fontSize: 10, fontWeight: '800', color: colors.indigoDark },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  slotText: { fontSize: 12, fontWeight: '800', color: colors.indigoDark },
  addr: { fontSize: 11, color: colors.slate500 },
  payLine: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.slate100 },
  payStatus: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  topRow: { flexDirection: 'row', gap: 10 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  id: { fontSize: 10, fontWeight: '800', color: colors.slate400 },
  title: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  sub: { fontSize: 11, color: colors.slate500 },
  amount: { fontSize: 13, fontWeight: '900', color: colors.slate900 },
  time: { fontSize: 10, color: colors.slate400, marginTop: 2 },
  pendingBox: {
    marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.amberSoft,
    borderWidth: 1, borderColor: colors.amberBorder, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  pendingText: { flex: 1, fontSize: 11, color: '#78350f', fontWeight: '600' },
  riderBox: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.slate100, gap: 8 },
  riderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  riderAvatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.slate900, alignItems: 'center', justifyContent: 'center' },
  riderName: { fontSize: 12, fontWeight: '800', color: colors.slate900 },
  riderEta: { fontSize: 11, color: colors.emeraldDark, fontWeight: '700' },
  callBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.emerald, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.slate200, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.emerald, borderRadius: 3 },
});
