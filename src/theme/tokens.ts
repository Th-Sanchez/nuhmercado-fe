import { Platform, type ViewStyle } from 'react-native';

export const colors = {
  primary: '#16794B',
  primaryDark: '#0F5A37',
  primarySoft: '#E8F5EE',
  primaryMuted: '#BCE3CE',
  accent: '#4CB782',

  secondary: '#E86F2C',
  secondaryDark: '#C2410C',
  secondarySoft: '#FEF1E8',
  secondaryBorder: '#F9C6A5',

  tertiary: '#0F766E',
  tertiarySoft: '#E6F4F1',

  background: '#FAF8F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EFEA',

  border: '#ECE7DF',
  borderStrong: '#DDD5C9',

  text: '#1C1917',
  textSecondary: '#57534E',
  textMuted: '#8C857E',

  error: '#DC2626',
  errorBackground: '#FEF2F2',
  errorBorder: '#FECACA',

  successBackground: '#E8F5EE',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  micro: 12,
  caption: 13,
  body: 15,
  bodyLarge: 16,
  subtitle: 18,
  title: 22,
  heading: 28,
  display: 34,
} as const;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const shadows: Record<'card' | 'elevated', ViewStyle> = {
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }) as ViewStyle,
  elevated: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.08,
      shadowRadius: 20,
    },
    android: {
      elevation: 5,
    },
    default: {},
  }) as ViewStyle,
};
