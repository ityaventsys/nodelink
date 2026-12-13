import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LOCATION_PRESETS, setLocationSource, useUserLocation } from '../state/locationStore';
import { colors, radius } from '../theme';

/** "Select GPS or Mock Location": the phone's real GPS, or a preset area for testing from anywhere. */
export function LocationPickerSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const loc = useUserLocation();

  const choose = (source: string) => {
    setLocationSource(source).catch(() => undefined);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.head}>
          <Text style={styles.title}>Select GPS or Mock Location</Text>
          <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={18} color={colors.slate700} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => choose('device')}
          style={[styles.gpsBtn, loc.source !== 'device' && { opacity: 0.92 }]}
          accessibilityRole="button"
          accessibilityLabel="Use current device GPS"
        >
          <Ionicons name="locate" size={18} color={colors.white} />
          <Text style={styles.gpsText}>Use Current Device GPS</Text>
          {loc.source === 'device' ? <Ionicons name="checkmark-circle" size={18} color={colors.white} /> : null}
        </Pressable>
        {loc.deviceCoords ? (
          <Text style={styles.coords}>
            Device: {loc.deviceCoords.latitude.toFixed(4)}, {loc.deviceCoords.longitude.toFixed(4)}
          </Text>
        ) : (
          <Text style={styles.coords}>{loc.status === 'denied' ? 'Location permission is off for NodeLink.' : 'Waiting for a GPS fix…'}</Text>
        )}

        <Text style={styles.sectionLabel}>MOCK LOCATIONS (FOR TESTING)</Text>
        <View style={styles.grid}>
          {LOCATION_PRESETS.map((p) => {
            const on = loc.source === p.key;
            return (
              <Pressable key={p.key} onPress={() => choose(p.key)} style={[styles.tile, on && styles.tileOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <Text style={[styles.tileName, on && { color: colors.white }]} numberOfLines={1}>{p.name}</Text>
                <Text style={[styles.tileCoords, on && { color: '#d1fae5' }]}>
                  {p.coords.latitude.toFixed(4)}, {p.coords.longitude.toFixed(4)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.6)' },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 16, gap: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.slate100 },
  title: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  close: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  gpsBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 13, borderRadius: radius.md, backgroundColor: colors.emerald },
  gpsText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  coords: { fontSize: 11, color: colors.slate500, textAlign: 'center', marginTop: -4 },
  sectionLabel: { fontSize: 10, fontWeight: '800', color: colors.slate500, letterSpacing: 0.5, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48.5%', padding: 12, borderRadius: radius.md, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.slate200 },
  tileOn: { backgroundColor: colors.emerald, borderColor: colors.emerald },
  tileName: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  tileCoords: { fontSize: 11, color: colors.slate500, marginTop: 2 },
});
