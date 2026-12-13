import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, formatNaira } from '../components/ui';
import { getCategory } from '../mock/categories';
import { resetPreferences, usePreferences } from '../state/preferences';
import { useApp } from '../state/AppProvider';
import { colors } from '../theme';

export default function AccountScreen({ onEditInterests }: { onEditInterests?: () => void }) {
  const { profile } = useApp();
  const prefs = usePreferences();
  if (!profile) return <SafeAreaView style={styles.root} edges={['top']} />;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={{ padding: 16, gap: 12 }}>
        <Card style={styles.profile}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{profile.initials}</Text></View>
          <View>
            <Text style={styles.name}>{profile.fullName}</Text>
            <Text style={styles.meta}>{profile.area} • Wallet: <Text style={{ fontWeight: '800' }}>{formatNaira(profile.walletBalance)}</Text></Text>
          </View>
        </Card>
        <Card style={{ gap: 6 }}>
          <Text style={styles.cardTitle}>Default Delivery Address</Text>
          <Text style={styles.addr}>{profile.defaultAddress}</Text>
        </Card>
        <Card style={{ gap: 10 }}>
          <Pressable onPress={onEditInterests} style={styles.interestsHead} accessibilityRole="button" accessibilityLabel="Edit interests">
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Discovery interests</Text>
              <Text style={styles.addr}>{prefs.categoryIds.length} selected · decides your pins, places and filters</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.slate400} />
          </Pressable>
          <View style={styles.tags}>
            {prefs.categoryIds.slice(0, 8).map((id) => (
              <View key={id} style={styles.tag}><Text style={styles.tagText}>{getCategory(id).label}</Text></View>
            ))}
            {prefs.categoryIds.length > 8 ? <View style={styles.tag}><Text style={styles.tagText}>+{prefs.categoryIds.length - 8} more</Text></View> : null}
          </View>
          {__DEV__ ? (
            <Button
              label="Testing: reset first-time setup"
              variant="soft"
              compact
              // The tabs layout notices "not completed" and sends you to the setup screen by itself.
              onPress={() => resetPreferences()}
            />
          ) : null}
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.slate900, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#34d399', fontSize: 16, fontWeight: '900' },
  name: { fontSize: 15, fontWeight: '800', color: colors.slate900 },
  meta: { fontSize: 11, color: colors.slate500, marginTop: 2 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: colors.slate900 },
  addr: { fontSize: 13, color: colors.slate500, lineHeight: 19 },
  interestsHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { backgroundColor: colors.emeraldSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { fontSize: 11, fontWeight: '700', color: colors.emeraldDark },
});
