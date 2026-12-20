import { Ionicons } from '@expo/vector-icons';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type {
  OptimizedItemBreakdown,
  PriceFreshness,
  SplitOptimizationOption,
  StoreOptimizationOption,
} from '../api/pricingApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface SplitPlanDetailModalProps {
  visible: boolean;
  split: SplitOptimizationOption | null;
  bestSingleStore: StoreOptimizationOption | null;
  onClose: () => void;
}

function formatCurrency(value: number | null | undefined): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatQuantity(value: number, unit: string): string {
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  return `${formatted} ${unit}`;
}

function getFreshnessBadge(
  freshness: PriceFreshness | null,
  ageInDays: number | null
): { label: string; bg: string; fg: string } | null {
  if (!freshness) {
    return null;
  }
  const days = typeof ageInDays === 'number' && Number.isFinite(ageInDays) ? ageInDays : null;
  const ageText =
    days === null ? '' : days <= 0 ? 'Hoje' : days === 1 ? 'Ontem' : `Há ${days} dias`;
  switch (freshness) {
    case 'HIGH':
      return { label: ageText || 'Recente', bg: colors.primarySoft, fg: colors.primary };
    case 'MEDIUM':
      return { label: ageText || 'Moderado', bg: colors.surfaceMuted, fg: colors.textSecondary };
    case 'LOW':
      return {
        label: ageText ? `Preço antigo • ${ageText.toLowerCase()}` : 'Preço antigo',
        bg: colors.secondarySoft,
        fg: colors.secondaryDark,
      };
    case 'EXPIRED':
      return {
        label: ageText ? `Vencido • ${ageText.toLowerCase()}` : 'Vencido',
        bg: colors.errorBackground,
        fg: colors.error,
      };
    default:
      return null;
  }
}

function renderItemBadge(item: OptimizedItemBreakdown) {
  if (item.status === 'MATCHED') {
    const freshnessBadge = getFreshnessBadge(item.freshness, item.ageInDays);
    return (
      <View style={styles.badgesRow}>
        {freshnessBadge ? (
          <View style={[styles.pill, { backgroundColor: freshnessBadge.bg }]}>
            <Text style={[styles.pillText, { color: freshnessBadge.fg }]}>
              {freshnessBadge.label}
            </Text>
          </View>
        ) : null}
        {item.promo ? (
          <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
            <Text style={[styles.pillText, { color: colors.secondaryDark }]}>Promoção</Text>
          </View>
        ) : null}
      </View>
    );
  }
  if (item.status === 'ESTIMATED') {
    return (
      <View style={styles.badgesRow}>
        <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
          <Text style={[styles.pillText, { color: colors.secondaryDark }]}>
            Estimado (média regional)
          </Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.badgesRow}>
      <View style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
        <Text style={[styles.pillText, { color: colors.textSecondary }]}>
          Sem preço na região
        </Text>
      </View>
    </View>
  );
}

export function SplitPlanDetailModal({
  visible,
  split,
  bestSingleStore,
  onClose,
}: SplitPlanDetailModalProps) {
  const stopNames = split?.stops.map((s) => s.storeName).join(' → ') ?? '';

  return (
    <Modal
      visible={visible && Boolean(split)}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Compra em 2 mercados</Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {stopNames}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar plano dividido"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {split ? (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              <View style={styles.compareCard}>
                <View style={styles.compareRow}>
                  <View style={styles.compareCol}>
                    <Text style={styles.compareLabel}>1 mercado</Text>
                    <Text style={styles.compareStore} numberOfLines={1}>
                      {bestSingleStore?.storeName ?? 'Melhor único'}
                    </Text>
                    <Text style={styles.compareValueMuted}>
                      {formatCurrency(bestSingleStore?.effectiveCost)}
                    </Text>
                  </View>
                  <View style={styles.compareDivider} />
                  <View style={styles.compareCol}>
                    <Text style={styles.compareLabelActive}>2 mercados</Text>
                    <Text style={styles.compareStore} numberOfLines={1}>
                      Rota otimizada
                    </Text>
                    <Text style={styles.compareValueActive}>
                      {formatCurrency(split.effectiveCost)}
                    </Text>
                  </View>
                </View>

                {split.savingsVsBestSingleStore > 0 ? (
                  <View
                    style={[
                      styles.savingsBanner,
                      split.recommended ? styles.savingsBannerGood : styles.savingsBannerNeutral,
                    ]}
                  >
                    <Ionicons
                      name={split.recommended ? 'trending-down-outline' : 'information-circle-outline'}
                      size={16}
                      color={split.recommended ? colors.primaryDark : colors.secondaryDark}
                    />
                    <Text
                      style={[
                        styles.savingsBannerText,
                        split.recommended ? styles.savingsTextGood : styles.savingsTextNeutral,
                      ]}
                    >
                      {split.recommended
                        ? `Economia líquida de ${formatCurrency(split.savingsVsBestSingleStore)}`
                        : `Economiza ${formatCurrency(split.savingsVsBestSingleStore)} (abaixo do mínimo de ${formatCurrency(split.minSplitSavingsThreshold)})`}
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.savingsBanner, styles.savingsBannerNeutral]}>
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={colors.secondaryDark}
                    />
                    <Text style={[styles.savingsBannerText, styles.savingsTextNeutral]}>
                      Dividir sai {formatCurrency(Math.abs(split.savingsVsBestSingleStore))} mais caro considerando o deslocamento.
                    </Text>
                  </View>
                )}

                <View style={styles.breakdownList}>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>Subtotal dos itens</Text>
                    <Text style={styles.breakdownValue}>{formatCurrency(split.itemsSubtotal)}</Text>
                  </View>
                  {split.totalRouteDistanceKm !== null ? (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>
                        Rota completa ({split.totalRouteDistanceKm.toFixed(1).replace('.', ',')} km
                        {split.estimatedTotalMinutes !== null
                          ? ` • ~${split.estimatedTotalMinutes} min`
                          : ''}
                        )
                      </Text>
                      <Text style={styles.breakdownValue}>{formatCurrency(split.travelCost)}</Text>
                    </View>
                  ) : null}
                  {split.timeCost > 0 ? (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Custo de tempo</Text>
                      <Text style={styles.breakdownValue}>{formatCurrency(split.timeCost)}</Text>
                    </View>
                  ) : null}
                  {split.secondStopPenalty > 0 ? (
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Penalidade 2ª parada</Text>
                      <Text style={styles.breakdownValue}>
                        {formatCurrency(split.secondStopPenalty)}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {split.stops.map((stop) => {
                const isFirst = stop.stopOrder === 1;
                return (
                  <View key={stop.storeId} style={styles.stopCard}>
                    <View style={styles.stopHeader}>
                      <View
                        style={[
                          styles.stopBadge,
                          { backgroundColor: isFirst ? colors.primary : colors.tertiary },
                        ]}
                      >
                        <Text style={styles.stopBadgeText}>{stop.stopOrder}</Text>
                      </View>
                      <View style={styles.stopHeaderText}>
                        <Text style={styles.stopEyebrow}>Parada {stop.stopOrder}</Text>
                        <Text style={styles.stopName} numberOfLines={1}>
                          {stop.storeName}
                        </Text>
                        <Text style={styles.stopAddress} numberOfLines={1}>
                          {stop.ratingsCount && stop.averageRating !== null && stop.averageRating !== undefined
                            ? `★ ${stop.averageRating.toFixed(1).replace('.', ',')} (${stop.ratingsCount}) • `
                            : ''}
                          {stop.address}
                        </Text>
                      </View>
                      <View style={styles.stopTotalBlock}>
                        <Text style={styles.stopSubtotalLabel}>
                          {stop.itemsCount} {stop.itemsCount === 1 ? 'item' : 'itens'}
                        </Text>
                        <Text style={styles.stopSubtotalValue}>
                          {formatCurrency(stop.itemsSubtotal)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.stopItemsList}>
                      {stop.items.map((item) => (
                        <View key={item.shoppingListItemId} style={styles.itemRow}>
                          <View style={styles.itemMain}>
                            <Text style={styles.itemName} numberOfLines={2}>
                              {item.canonicalProductName}
                            </Text>
                            <Text style={styles.itemMeta} numberOfLines={1}>
                              {formatQuantity(item.desiredQuantity, item.desiredUnit)}
                              {item.matchedVariantName ? ` • ${item.matchedVariantName}` : ''}
                            </Text>
                            {renderItemBadge(item)}
                          </View>
                          <Text style={styles.itemPrice}>
                            {item.status === 'UNAVAILABLE'
                              ? '—'
                              : formatCurrency(item.calculatedPrice)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '90%',
    minHeight: '55%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 1,
  },
  headerSub: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  compareCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  compareCol: {
    flex: 1,
    gap: 2,
  },
  compareDivider: {
    width: 1,
    height: 52,
    backgroundColor: colors.border,
  },
  compareLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    textTransform: 'uppercase',
  },
  compareLabelActive: {
    color: colors.tertiary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    textTransform: 'uppercase',
  },
  compareStore: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  compareValueMuted: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  compareValueActive: {
    color: colors.tertiary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  savingsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
  },
  savingsBannerGood: {
    backgroundColor: colors.primarySoft,
  },
  savingsBannerNeutral: {
    backgroundColor: colors.secondarySoft,
  },
  savingsBannerText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  savingsTextGood: {
    color: colors.primaryDark,
  },
  savingsTextNeutral: {
    color: colors.secondaryDark,
  },
  breakdownList: {
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  breakdownLabel: {
    flex: 1,
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  breakdownValue: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  stopCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  stopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  stopBadge: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBadgeText: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  stopHeaderText: {
    flex: 1,
    gap: 1,
  },
  stopEyebrow: {
    color: colors.textMuted,
    fontFamily: fonts.bold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stopName: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  stopAddress: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  stopTotalBlock: {
    alignItems: 'flex-end',
    gap: 1,
  },
  stopSubtotalLabel: {
    color: colors.textMuted,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  stopSubtotalValue: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle,
  },
  stopItemsList: {
    gap: spacing.xs + 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  itemMain: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  itemMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  itemPrice: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: 11,
  },
});
