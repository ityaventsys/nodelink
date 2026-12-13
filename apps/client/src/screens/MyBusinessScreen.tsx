import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chip, EmptyState, formatNaira } from '../components/ui';
import { modeLabel } from '../domain/booking';
import type { MerchantDashboard, PublishedListing } from '../domain/types';
import { getCategory } from '../mock/categories';
import { SAMPLE_CAPTIONS } from '../mock/captionParser';
import { api } from '../services';
import { useApp } from '../state/AppProvider';
import { getUserCenter } from '../state/locationStore';
import { colors } from '../theme';

export default function MyBusinessScreen({ onPublished }: { onPublished?: () => void }) {
  const { orders, acceptAndDispatch, bookings, publishFromCaption, openQr, profile } = useApp();
  const [caption, setCaption] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [published, setPublished] = useState<PublishedListing | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [dash, setDash] = useState<MerchantDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setDash(await api.getMerchantDashboard());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    }
  }, []);

  // Reload whenever the shared orders list changes (new order / dispatch).
  useEffect(() => {
    load();
  }, [load, orders]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const dispatch = async (id: string) => {
    try {
      await acceptAndDispatch(id);
      Alert.alert('Order confirmed', `Hub rider requested for #${id}.`);
    } catch (e) {
      Alert.alert('Could not dispatch', e instanceof Error ? e.message : 'Try again');
    }
  };

  const extract = async () => {
    if (!caption.trim() || extracting) return;
    setExtracting(true);
    setExtractError(null);
    setPublished(null);
    try {
      setPublished(await publishFromCaption(caption, getUserCenter()));
    } catch (e) {
      setExtractError(e instanceof Error ? e.message : 'Could not read that post');
    } finally {
      setExtracting(false);
    }
  };

  if (!dash) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        {error ? (
          <View style={{ padding: 24, gap: 10, alignItems: 'center' }}>
            <Text style={{ color: '#b91c1c', fontSize: 12 }}>{error}</Text>
            <Button label="Retry" onPress={load} compact variant="soft" />
          </View>
        ) : (
          <ActivityIndicator color={colors.emerald} style={{ marginTop: 40 }} />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{dash.merchantName}</Text>
            {dash.tier1Indexed ? <Chip label="Tier 1 Indexed" tone="dark" /> : null}
          </View>
          <Text style={styles.sub}>Surfaced in NodeLink AI Discovery • {dash.area}</Text>
        </View>
        <Text style={styles.views}>{dash.aiViews} AI Views</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.perf}>
          <Chip label="AI DISCOVERY PERFORMANCE" />
          <Text style={styles.range}>Last 7 days</Text>
          <View style={styles.statsRow}>
            <Stat value={String(dash.aiMatches)} label="AI Matches" />
            <Stat value={String(dash.cartAdds)} label="Cart Adds" accent />
            <Stat value={`₦${Math.round(dash.aiGmv / 1000)}k`} label="AI GMV" />
          </View>
        </View>

        {/* AI Social Post & Reel Extractor */}
        <View style={styles.extractor}>
          <View style={styles.extractHead}>
            <View style={styles.extractIcon}><Ionicons name="sparkles" size={16} color={colors.white} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.extractTitle}>AI Social Post & Reel Extractor</Text>
              <Text style={styles.extractSub}>Paste an Instagram or TikTok caption. We detect whether it is a service, stay or product and publish a live pin.</Text>
            </View>
          </View>
          <View style={styles.sampleRow}>
            <Pressable onPress={() => setCaption(SAMPLE_CAPTIONS.service)} style={styles.sampleBtn} accessibilityRole="button"><Text style={styles.sampleText}>Service sample</Text></Pressable>
            <Pressable onPress={() => setCaption(SAMPLE_CAPTIONS.product)} style={styles.sampleBtn} accessibilityRole="button"><Text style={styles.sampleText}>Product sample</Text></Pressable>
          </View>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="Paste your post caption here…"
            placeholderTextColor={colors.slate400}
            multiline
            style={styles.captionInput}
          />
          <Button label={extracting ? 'Reading your post…' : 'Extract & Publish to Map'} icon="sparkles" onPress={extract} disabled={!caption.trim() || extracting} />
          {extractError ? <Text style={styles.error}>{extractError}</Text> : null}
          {published ? <PublishedCard listing={published} onView={() => onPublished?.()} /> : null}
        </View>

        {/* Incoming service & stay bookings (while testing, bookings you make as a customer land here too) */}
        <Text style={styles.sectionLabel}>INCOMING SERVICE BOOKINGS ({bookings.length})</Text>
        {bookings.length === 0 ? <EmptyState text="No bookings yet. When customers book a slot, it appears here." /> : null}
        {bookings.map((b) => (
          <Card key={b.code} style={{ gap: 6 }}>
            <View style={styles.orderTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderTitle}>#{b.code} • {b.serviceTitle}</Text>
                <Text style={styles.bookingWho}>{profile?.fullName ?? 'Customer'} · {b.merchantName}</Text>
              </View>
              <Text style={styles.orderAmt}>{formatNaira(b.total)}</Text>
            </View>
            <View style={styles.bookingMeta}>
              <Chip label={`${b.dateLabel} • ${b.timeSlot}`} />
              <View style={styles.modeBadge}><Text style={styles.modeBadgeText}>{modeLabel(b.mode)}</Text></View>
              <Text style={styles.bookingPay}>{b.paymentLabel}</Text>
            </View>
            {b.mode === 'HOME_CALL' ? <Text style={styles.bookingWho}>Travel to: {b.serviceAddress}</Text> : null}
            {b.note ? <Text style={styles.bookingNote}>“{b.note}”</Text> : null}
            <Button label="View check-in pass" icon="qr-code-outline" variant="soft" compact onPress={() => openQr(b)} />
          </Card>
        ))}

        <Text style={styles.sectionLabel}>INCOMING PRODUCT ORDERS</Text>
        {dash.orders.length === 0 ? <EmptyState text="No storefront orders yet." /> : null}

        {dash.orders.map((o) => {
          const pending = o.status === 'PENDING_MERCHANT_CONFIRMATION';
          return (
            <Card key={o.id} style={{ gap: 10 }}>
              <View style={styles.orderTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderTitle}>#{o.id} • {o.subtitle}</Text>
                  <Text style={styles.orderSub}>
                    {pending ? `Buyer drop-off: ${o.dropoff ?? '—'}` : `${o.rider?.name} • ${o.rider?.plate}`}
                  </Text>
                </View>
                <Text style={styles.orderAmt}>{formatNaira(o.amount)}</Text>
              </View>
              {pending ? (
                <Button label="Accept & Request Hub Rider" icon="bicycle-outline" onPress={() => dispatch(o.id)} />
              ) : (
                <Chip label={`Rider dispatched • ${o.rider?.etaLabel ?? ''}`} />
              )}
            </Card>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function PublishedCard({ listing, onView }: { listing: PublishedListing; onView: () => void }) {
  const cat = getCategory(listing.categoryId);
  const isProduct = listing.type === 'PRODUCT';
  const rows: [string, string][] = [
    ['Type', listing.type === 'SERVICE' ? 'Bookable service' : listing.type === 'STAY' ? 'Stay / reservation' : 'Product (add to cart)'],
    ['Title', listing.title],
    ['Price', formatNaira(listing.price)],
    ['Category', cat.label],
  ];
  if (!isProduct && listing.durationMinutes) rows.push(['Duration', `${listing.durationMinutes} mins`]);
  if (listing.type === 'SERVICE') rows.push(['Mode', listing.mode === 'BOTH' ? 'In-shop or home service' : listing.mode === 'HOME_CALL' ? 'Home service only' : 'In-shop only']);
  if (listing.homeFee > 0) rows.push(['Home travel fee', formatNaira(listing.homeFee)]);
  return (
    <View style={styles.published}>
      <View style={styles.publishedHead}>
        <Ionicons name="checkmark-circle" size={18} color={colors.emeraldDark} />
        <Text style={styles.publishedTitle}>Published live on the Explore map</Text>
      </View>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.kv}>
          <Text style={styles.k}>{k}</Text>
          <Text style={styles.v} numberOfLines={2}>{v}</Text>
        </View>
      ))}
      <Button label="View on Map" icon="map-outline" variant="dark" compact onPress={onView} />
    </View>
  );
}

function Stat({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statVal, accent && { color: colors.emeraldDark }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16, backgroundColor: colors.slate900 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { fontSize: 15, fontWeight: '800', color: colors.white },
  sub: { fontSize: 11, color: colors.slate400, marginTop: 2 },
  views: { fontSize: 13, fontWeight: '800', color: '#34d399' },
  perf: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.emeraldBorder, backgroundColor: colors.white, gap: 8 },
  range: { position: 'absolute', right: 14, top: 14, fontSize: 11, color: colors.slate500 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  stat: { flex: 1, backgroundColor: colors.bg, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  statVal: { fontSize: 18, fontWeight: '900', color: colors.slate900 },
  statLabel: { fontSize: 11, color: colors.slate500, marginTop: 2 },
  orderTop: { flexDirection: 'row', gap: 8 },
  sectionLabel: { fontSize: 11, fontWeight: '900', color: colors.slate500, letterSpacing: 0.5, marginTop: 6 },
  extractor: { padding: 14, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.indigoBorder, gap: 10 },
  extractHead: { flexDirection: 'row', gap: 10 },
  extractIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.indigo, alignItems: 'center', justifyContent: 'center' },
  extractTitle: { fontSize: 14, fontWeight: '800', color: colors.slate900 },
  extractSub: { fontSize: 11, color: colors.slate500, marginTop: 2, lineHeight: 16 },
  sampleRow: { flexDirection: 'row', gap: 8 },
  sampleBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: colors.indigoSoft },
  sampleText: { fontSize: 11, fontWeight: '800', color: colors.indigoDark },
  captionInput: { minHeight: 84, textAlignVertical: 'top', backgroundColor: colors.slate100, borderRadius: 12, padding: 12, fontSize: 13, color: colors.slate900 },
  error: { fontSize: 12, color: '#b91c1c', fontWeight: '600' },
  published: { padding: 12, borderRadius: 14, backgroundColor: colors.emeraldSoft, borderWidth: 1, borderColor: colors.emeraldBorder, gap: 6 },
  publishedHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  publishedTitle: { fontSize: 13, fontWeight: '800', color: colors.emeraldDark },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  k: { fontSize: 11, color: colors.slate500, fontWeight: '700' },
  v: { flexShrink: 1, fontSize: 11, fontWeight: '800', color: colors.slate900, textAlign: 'right' },
  bookingWho: { fontSize: 11, color: colors.slate500 },
  bookingMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  modeBadge: { backgroundColor: colors.indigoSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  modeBadgeText: { fontSize: 10, fontWeight: '800', color: colors.indigoDark },
  bookingPay: { fontSize: 11, fontWeight: '700', color: colors.slate500 },
  bookingNote: { fontSize: 11, fontStyle: 'italic', color: colors.slate700 },
  orderTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  orderSub: { fontSize: 11, color: colors.emeraldDark, fontWeight: '600', marginTop: 2 },
  orderAmt: { fontSize: 13, fontWeight: '900', color: colors.slate900 },
});
