import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ListsScreen } from '../screens/ListsScreen';
import { ShoppingListDetailScreen } from '../screens/ShoppingListDetailScreen';
import { colors, typography } from '../theme/tokens';
import type { ListsStackParamList } from './types';

const Stack = createNativeStackNavigator<ListsStackParamList>();

export function ListsStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: {
          color: colors.text,
          fontSize: typography.title,
          fontWeight: '700',
        },
        headerTintColor: colors.primary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="ListsHome" component={ListsScreen} options={{ title: 'Listas' }} />
      <Stack.Screen
        name="ListDetail"
        component={ShoppingListDetailScreen}
        options={({ route }) => ({ title: route.params.listName })}
      />
    </Stack.Navigator>
  );
}
