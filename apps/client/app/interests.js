import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import InterestsScreen from '../src/screens/InterestsScreen';

// Stack screen outside the tabs.
//   /interests            first-time setup right after login (can't be swiped away)
//   /interests?edit=1     opened later from Explore (Preferences button) or Account
export default function Interests() {
  const router = useRouter();
  const { edit } = useLocalSearchParams();
  const editing = edit === '1';
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: editing }} />
      <InterestsScreen
        mode={editing ? 'edit' : 'setup'}
        onDone={() => (editing ? router.back() : router.replace('/(tabs)/explore'))}
      />
    </>
  );
}
