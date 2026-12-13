import { useRouter } from 'expo-router';
import ExploreScreen from '../../src/screens/ExploreScreen';

export default function Explore() {
  const router = useRouter();
  // "Send Package" opens the in-app ParcelSheet (stub, mock data) for now.
  // To hand it to the live parcel flow later, pass onSendParcel={() => router.push('/(main)')}.
  return (
    <ExploreScreen
      onGoToOrders={() => router.navigate('/(tabs)/orders')}
      onEditInterests={() => router.push('/interests?edit=1')}
    />
  );
}
