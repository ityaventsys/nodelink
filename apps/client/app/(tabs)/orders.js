import { useRouter } from 'expo-router';
import OrdersScreen from '../../src/screens/OrdersScreen';

export default function Orders() {
  const router = useRouter();
  return <OrdersScreen onAcceptInBizMode={() => router.navigate('/(tabs)/my-business')} />;
}
