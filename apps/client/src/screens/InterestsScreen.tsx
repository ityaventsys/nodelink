import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '../components/ui';
import { ALL_CATEGORY_IDS, categoriesByGroup, CATEGORIES, GROUP_META, GROUP_ORDER } from '../mock/categories';
import { savePreferences, skipPreferences, usePreferences } from '../state/preferences';
import { colors } from '../theme';

/**
 * "What should NodeLink discover near you?" check list.
 *  - setup: first time after login. Everything starts selected; the X skips with all selected.
 *  - edit : opened later from the Preferences button on Explore (or Account). The X closes without saving.
 * The choice drives the map pins, the pills under the search bar and the places list.
 */
export default function InterestsScreen({ mode, onDone }: { mode: 'setup' | 'edit'; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const prefs = usePreferences();
  const [selected, setSelected] = useState<Set<string>>(new Set(ALL_CATEGORY_IDS));
  const [seeded, setSeeded] = useState(mode === 'setup');
  const [busy, setBusy] = useState(false);

  // In edit mode start from what is saved, once it has loaded.
  useEffect(() => {
    if (mode === 'edit' && prefs.loaded && !seeded) {
      setSelected(new Set(prefs.categoryIds));
      setSeeded(true);
    }
  }, [mode, prefs.loaded, prefs.categoryIds, seeded]);

  // First-time users go through this screen (or skip it with the X), so the hardware back button is ignored.
  useEffect(() => {
    if (mode !== 'setup') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [mode]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const count = selected.size;

  const save = async () => {
    if (count === 0 || busy) return;
    setBusy(true);
    await savePreferences(CATEGORIES.filter((c) => selected.has(c.id)).map((c) => c.id));
    onDone();
  };

  const close = async () => {
    if (busy) return;
    if (mode === 'edit') return onDone();
    setBusy(true);
    await skipPreferences(); // skipping the first-time setup keeps everything selected
    onDone();
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headTop}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <View style={styles.kicker}>
              <Text style={styles.kickerText}>{mode === 'setup' ? 'First-Time User Preferences' : 'Filter & Favorites Checklist'}</Text>
            </View>
            <Text style={styles.title}>What should NodeLink discover near you?</Text>
          </View>
          <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel={mode === 'setup' ? 'Skip' : 'Close without saving'}>
            <Ionicons name="close" size={20} color={colors.slate700} />
          </Pressable>
        </View>

        <View style={styles.counterRow}>
          <Text style={styles.counter}>
            <Text style={{ color: colors.emeraldDark, fontWeight: '900' }}>{count}</Text> of {CATEGORIES.length} categories selected
          </Text>
          <View style={styles.bulk}>
            <Pressable onPress={() => setSelected(new Set(ALL_CATEGORY_IDS))} hitSlop={8}><Text style={styles.selectAll}>Select All</Text></Pressable>
            <View style={styles.bulkDivider} />
            <Pressable onPress={() => setSelected(new Set())} hitSlop={8}><Text style={styles.clearAll}>Clear All</Text></Pressable>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 18 }} showsVerticalScrollIndicator={false}>
        {GROUP_ORDER.map((g) => (
          <View key={g}>
            <View style={styles.groupHead}>
              <Text style={styles.groupTitle}>{GROUP_META[g].title.toUpperCase()}</Text>
              <Text style={[styles.groupCaption, g === 'landmark' && { color: '#b45309' }]}>{GROUP_META[g].caption}</Text>
            </View>
            <View style={{ gap: 6 }}>
              {categoriesByGroup(g).map((c) => {
                const on = selected.has(c.id);
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => toggle(c.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.row, on ? styles.rowOn : styles.rowOff]}
                  >
                    <View style={[styles.iconWrap, { backgroundColor: on ? colors.emerald : colors.slate100 }]}>
                      <Ionicons name={c.icon as IconName} size={19} color={on ? colors.white : colors.slate700} />
                    </View>
                    <Text style={styles.rowLabel}>{c.label}</Text>
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.emerald : colors.slate400} />
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: 12 + insets.bottom }]}>
        <Pressable
          onPress={save}
          disabled={count === 0 || busy}
          style={[styles.saveBtn, (count === 0 || busy) && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Save and update map"
        >
          <Ionicons name="checkmark-circle-outline" size={20} color="#34d399" />
          <Text style={styles.saveText}>{count === 0 ? 'Pick at least one' : `Save & Update Map (${count})`}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: colors.white, borderBottomWidth: 1, borderBottomColor: colors.slate200, gap: 10 },
  headTop: { flexDirection: 'row', alignItems: 'flex-start' },
  kicker: { alignSelf: 'flex-start', backgroundColor: colors.emeraldSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  kickerText: { fontSize: 10, fontWeight: '800', color: colors.emeraldDark, letterSpacing: 0.6, textTransform: 'uppercase' },
  title: { fontSize: 19, fontWeight: '800', color: colors.slate900, marginTop: 6, lineHeight: 24 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.slate100, alignItems: 'center', justifyContent: 'center' },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { fontSize: 13, fontWeight: '700', color: colors.slate700 },
  bulk: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bulkDivider: { width: 1, height: 16, backgroundColor: colors.slate200 },
  selectAll: { fontSize: 13, fontWeight: '800', color: colors.emeraldDark },
  clearAll: { fontSize: 13, fontWeight: '800', color: colors.slate500 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  groupTitle: { fontSize: 12, fontWeight: '900', color: colors.slate900, letterSpacing: 0.5 },
  groupCaption: { fontSize: 11, fontWeight: '700', color: colors.emeraldDark },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 16, borderWidth: 1 },
  rowOn: { backgroundColor: '#ecfdf5', borderColor: '#6ee7b7' },
  rowOff: { backgroundColor: colors.white, borderColor: colors.slate200 },
  iconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: '800', color: colors.slate900 },
  bar: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.slate200 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, borderRadius: 18, backgroundColor: colors.slate900 },
  saveText: { color: colors.white, fontSize: 14, fontWeight: '800' },
});
