import { useRouter } from 'expo-router';
import MyBusinessScreen from '../../src/screens/MyBusinessScreen';

export default function MyBusiness() {
  const router = useRouter();
  // After a caption is published, jump to the Explore map where the new pin is waiting.
  return <MyBusinessScreen onPublished={() => router.navigate('/(tabs)/explore')} />;
}
