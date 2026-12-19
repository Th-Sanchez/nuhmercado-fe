import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ListsScreen } from '../screens/ListsScreen';
import { OptimizeListScreen } from '../screens/OptimizeListScreen';
import { ShoppingListDetailScreen } from '../screens/ShoppingListDetailScreen';
import { colors, fonts, typography } from '../theme/tokens';
import type { ListsStackParamList } from './types';

const Stack = createNativeStackNavigator<ListsStackParamList>();

export function ListsStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: {
          color: colors.text,
          fontFamily: fonts.bold,
          fontSize: typography.subtitle + 2,
        },
        headerTintColor: colors.text,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen
        name="ListsHome"
        component={ListsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ListDetail"
        component={ShoppingListDetailScreen}
        options={({ route }) => ({ title: route.params.listName })}
      />
      <Stack.Screen
        name="OptimizeList"
        component={OptimizeListScreen}
        options={{ title: 'Onde comprar?' }}
      />
    </Stack.Navigator>
  );
}
