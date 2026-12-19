import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, spacing, typography } from '../theme/tokens';

interface BrandMarkProps {
  variant?: 'hero' | 'inline';
  locationLabel?: string;
}

export function BrandMark({ variant = 'inline', locationLabel }: BrandMarkProps) {
  if (variant === 'hero') {
    return (
      <View style={styles.heroContainer}>
        <View style={styles.heroSquare}>
          <Ionicons name="basket-outline" size={34} color={colors.primary} />
        </View>
        <View style={styles.leafBadge}>
          <Ionicons name="leaf" size={14} color={colors.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.inlineRow}>
      <View style={styles.inlineBrand}>
        <Ionicons name="basket-outline" size={22} color={colors.primary} />
        <Text style={styles.inlineWordmark}>NuhMercado</Text>
      </View>
      {locationLabel ? (
        <View style={styles.locationPill}>
          <Ionicons name="location-outline" size={13} color={colors.primary} />
          <Text style={styles.locationText}>{locationLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heroContainer: {
    width: 78,
    height: 78,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  heroSquare: {
    width: 68,
    height: 68,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  inlineBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineWordmark: {
    color: colors.primary,
    fontFamily: fonts.extraBold,
    fontSize: 19,
    letterSpacing: -0.3,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceMuted,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  locationText: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: typography.micro,
  },
});
