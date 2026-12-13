import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { colors } from '../theme';
import type { IconName } from './ui';

/** Round floating button like the ones stacked on the right edge of Google Maps. */
export function MapFab({
  icon,
  label,
  onPress,
  primary,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Filled brand-colour button (the "directions" slot; here it is Send Parcel). */
  primary?: boolean;
  /** Highlighted state, e.g. "centred on my location". */
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, primary && styles.primary, pressed && { opacity: 0.85 }]}
    >
      <Ionicons name={icon} size={22} color={primary ? colors.white : active ? colors.blue : colors.slate700} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  primary: { backgroundColor: colors.emerald },
});
