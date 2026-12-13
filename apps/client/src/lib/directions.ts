import { Alert, Linking } from 'react-native';
import type { LatLng } from '../domain/types';

/** Opens Google Maps (app or browser) with driving directions to the place. */
export function openDirections(to: LatLng) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${to.latitude},${to.longitude}&travelmode=driving`;
  Linking.openURL(url).catch(() => Alert.alert('Could not open maps', 'No app on this device can show directions.'));
}
