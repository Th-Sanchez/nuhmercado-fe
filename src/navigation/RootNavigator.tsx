import { Ionicons } from '@expo/vector-icons';
import { type BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HistoryScreen } from '../screens/HistoryScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { ScanScreen } from '../screens/ScanScreen';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';
import { ListsStackNavigator } from './ListsStackNavigator';
import type { RootTabParamList } from './types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const Tab = createBottomTabNavigator<RootTabParamList>();

const tabIcons: Record<keyof RootTabParamList, { active: IoniconName; inactive: IoniconName; label: string }> = {
  Lists: { active: 'list', inactive: 'list-outline', label: 'Listas' },
  Scan: { active: 'scan', inactive: 'scan-outline', label: 'Escanear' },
  History: { active: 'time', inactive: 'time-outline', label: 'Histórico' },
  Profile: { active: 'person', inactive: 'person-outline', label: 'Perfil' },
};

function FreshMarketTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBarContainer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const routeKey = route.name as keyof RootTabParamList;
        const meta = tabIcons[routeKey];
        const { options } = descriptors[route.key];

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        const onLongPress = () => {
          navigation.emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? meta.label}
            onPress={onPress}
            onLongPress={onLongPress}
            style={styles.tabItem}
          >
            <View style={[styles.tabPill, isFocused && styles.tabPillActive]}>
              <Ionicons
                name={isFocused ? meta.active : meta.inactive}
                size={21}
                color={isFocused ? colors.surface : colors.textSecondary}
              />
              <Text
                style={[styles.tabLabel, isFocused && styles.tabLabelActive]}
                numberOfLines={1}
              >
                {meta.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function RootNavigator() {
  return (
    <Tab.Navigator
      tabBar={(props) => <FreshMarketTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: {
          color: colors.text,
          fontFamily: fonts.bold,
          fontSize: typography.title,
        },
        headerShadowVisible: false,
      }}
    >
      <Tab.Screen
        name="Lists"
        component={ListsStackNavigator}
        options={{ title: 'Listas', headerShown: false }}
      />
      <Tab.Screen
        name="Scan"
        component={ScanScreen}
        options={{ title: 'Escanear' }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{ title: 'Histórico', headerShown: false }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Perfil', headerShown: false }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: spacing.xs + 4,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
    minWidth: 68,
  },
  tabPillActive: {
    backgroundColor: colors.primary,
  },
  tabLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: 11.5,
  },
  tabLabelActive: {
    color: colors.surface,
    fontFamily: fonts.bold,
  },
});
