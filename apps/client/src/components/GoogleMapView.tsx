import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type MapStyleElement } from 'react-native-maps';
// Same hook the legacy map screens use: keeps custom markers from redrawing every frame on Android.
import { useMarkerRedraw } from '../../lib/useMarkerRedraw';
import type { LatLng } from '../domain/types';
import { colors } from '../theme';

export interface MapPin {
  id: string;
  /**
   * 1A = NodeLink product storefront (emerald price pill, add to cart)
   * 1B = NodeLink service or stay (indigo pill, "Book • ₦5,000" / "Stay • ₦48,000", booked into a slot)
   * 2  = landmark, artisan or Google listing (slate pill)
   */
  tier: '1A' | '1B' | '2';
  /** Text on the pill: a price ("₦9,200", "Book • ₦5,000") for Tier 1, or a one-word category for Tier 2. */
  label: string;
  /** Full name, used for accessibility. */
  title: string;
  coordinate: LatLng;
  /** Rank badge shown in split view (Top Picks). */
  number?: number;
  /** The selected Top Pick or the place whose card is open: drawn dark. */
  highlighted?: boolean;
}

/** Imperative camera controls the Explore screen needs. */
export interface MapHandle {
  recenter: (c: LatLng, zoom?: number) => void;
  focus: (c: LatLng) => void;
  fit: (coords: LatLng[]) => void;
}

export interface GoogleMapProps {
  pins: MapPin[];
  hub?: { label: string; coordinate: LatLng };
  /** Where the map starts and re-centres. */
  center: LatLng;
  /** Changes when the position source changes (GPS fix arrives, mock location picked): flies the camera to `center`. */
  centerKey: string;
  /** Turns on Google's blue dot (the real device GPS). Only pass true once permission is granted. */
  userLocationEnabled: boolean;
  /** Draws a "You" marker here instead. Used for mock locations, where the phone is somewhere else. */
  youMarker?: LatLng;
  onPressPin: (pin: MapPin) => void;
  onMapPress?: () => void;
  onUserMoved?: () => void;
  topPadding?: number;
  /** Space covered by the bottom sheet. Also keeps the Google logo visible above it. */
  bottomPadding: number;
}

const DELTA = 0.014;

// Hide Google's own business pins so they don't compete with NodeLink's.
const QUIET_STYLE: MapStyleElement[] = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];

export const GoogleMapView = forwardRef<MapHandle, GoogleMapProps>(function GoogleMapView(
  { pins, hub, center, centerKey, userLocationEnabled, youMarker, onPressPin, onMapPress, onUserMoved, topPadding = 0, bottomPadding },
  ref,
) {
  const mapRef = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const centerRef = useRef(center);
  centerRef.current = center;

  // Fly to the chosen position when the source changes, not on every small GPS update.
  useEffect(() => {
    if (!ready) return;
    const c = centerRef.current;
    mapRef.current?.animateToRegion({ latitude: c.latitude, longitude: c.longitude, latitudeDelta: DELTA, longitudeDelta: DELTA }, 600);
  }, [ready, centerKey]);

  useImperativeHandle(
    ref,
    () => ({
      recenter(c, zoom = 16) {
        mapRef.current?.animateCamera({ center: c, zoom }, { duration: 500 });
      },
      focus(c) {
        mapRef.current?.animateCamera({ center: c }, { duration: 300 });
      },
      fit(coords) {
        if (coords.length === 0) return;
        mapRef.current?.fitToCoordinates(coords, { edgePadding: { top: 40, right: 60, bottom: 40, left: 60 }, animated: true });
      },
    }),
    [],
  );

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      provider={PROVIDER_GOOGLE}
      customMapStyle={QUIET_STYLE}
      initialRegion={{ latitude: center.latitude, longitude: center.longitude, latitudeDelta: DELTA, longitudeDelta: DELTA }}
      mapPadding={{ top: topPadding, right: 0, bottom: bottomPadding, left: 0 }}
      onMapReady={() => setReady(true)}
      onPress={() => onMapPress?.()}
      onPanDrag={() => onUserMoved?.()}
      showsUserLocation={userLocationEnabled}
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      moveOnMarkerPress={false}
    >
      {youMarker ? <YouMarker coordinate={youMarker} /> : null}
      {hub ? <HubMarker label={hub.label} coordinate={hub.coordinate} /> : null}
      {pins.map((pin) => (
        <PinMarker key={pin.id} pin={pin} onPress={onPressPin} />
      ))}
    </MapView>
  );
});

function PinMarker({ pin, onPress }: { pin: MapPin; onPress: (pin: MapPin) => void }) {
  const hi = !!pin.highlighted;
  // tracksViewChanges stays on only briefly after the look changes, then off for smooth panning.
  const tracks = useMarkerRedraw(`${pin.tier}|${pin.label}|${pin.number ?? ''}|${hi ? 1 : 0}`);
  const bg = hi ? colors.slate900 : pin.tier === '1A' ? colors.emerald : pin.tier === '1B' ? colors.indigo : '#334155';
  const dotColor = pin.tier === '1A' ? '#a7f3d0' : pin.tier === '1B' ? '#c7d2fe' : '#fbbf24';

  return (
    <Marker
      coordinate={pin.coordinate}
      anchor={{ x: 0.5, y: 1 }} // the pointer tip sits on the exact coordinate
      tracksViewChanges={tracks}
      zIndex={hi ? 30 : pin.tier === '2' ? 10 : 20}
      accessibilityLabel={`${pin.title}, ${pin.label}`}
      onPress={(e) => {
        e.stopPropagation(); // don't let the map's own onPress clear the selection we just made
        onPress(pin);
      }}
    >
      <View collapsable={false} style={styles.pinWrap}>
        <View style={[styles.pill, { backgroundColor: bg }]}>
          {typeof pin.number === 'number' ? (
            <View style={styles.rank}>
              <Text style={styles.rankText}>{pin.number}</Text>
            </View>
          ) : (
            <View style={[styles.dot, { backgroundColor: dotColor }]} />
          )}
          <Text style={styles.pillText} numberOfLines={1}>{pin.label}</Text>
        </View>
        <View style={[styles.pointer, { backgroundColor: bg }]} />
      </View>
    </Marker>
  );
}

function YouMarker({ coordinate }: { coordinate: LatLng }) {
  const tracks = useMarkerRedraw('you');
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks} zIndex={2}>
      <View collapsable={false} style={{ alignItems: 'center' }}>
        <View style={styles.youHalo}>
          <View style={styles.youDot} />
        </View>
        <View style={styles.youChip}>
          <Text style={styles.youText}>You</Text>
        </View>
      </View>
    </Marker>
  );
}

function HubMarker({ label, coordinate }: { label: string; coordinate: LatLng }) {
  const tracks = useMarkerRedraw(label);
  return (
    <Marker coordinate={coordinate} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={tracks} zIndex={5}>
      <View collapsable={false} style={styles.hub}>
        <View style={styles.hubDot} />
        <Text style={styles.hubText}>{label}</Text>
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  pinWrap: { alignItems: 'center', paddingBottom: 1 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 999, borderWidth: 2, borderColor: colors.white, maxWidth: 150,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  pointer: { width: 7, height: 7, transform: [{ rotate: '45deg' }], marginTop: -4, borderRightWidth: 1.5, borderBottomWidth: 1.5, borderColor: colors.white },
  rank: { minWidth: 15, height: 15, borderRadius: 8, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  rankText: { color: colors.slate900, fontSize: 10, fontWeight: '900' },
  youHalo: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(37,99,235,0.25)', alignItems: 'center', justifyContent: 'center' },
  youDot: { width: 13, height: 13, borderRadius: 7, backgroundColor: colors.blue, borderWidth: 2.5, borderColor: colors.white },
  youChip: { marginTop: 1, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, backgroundColor: 'rgba(15,23,42,0.88)' },
  youText: { color: colors.white, fontSize: 8, fontWeight: '800' },
  hub: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(15,23,42,0.92)',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
  },
  hubDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' },
  hubText: { color: colors.white, fontSize: 9, fontWeight: '700' },
});
