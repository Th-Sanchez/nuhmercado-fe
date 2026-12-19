import { Ionicons } from '@expo/vector-icons';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type BaseUnit,
  fetchMonthlySpending,
  fetchPriceVariations,
  fetchReceiptDetail,
  fetchReceiptHistory,
  type ProductPriceVariation,
  type ReceiptSummary,
} from '../api/historyApi';
import { deletePriceAlert, fetchPriceAlerts } from '../api/insightsApi';
import { BrandMark } from '../components/BrandMark';
import { ProductOffersModal } from '../components/ProductOffersModal';
import type { RootTabParamList } from '../navigation/types';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const UNIT_LABELS: Record<BaseUnit, string> = {
  KG: 'kg',
  L: 'L',
  UN: 'un',
};

const STORE_BAR_COLORS = [colors.primary, colors.secondary, colors.tertiary] as const;

function formatCurrency(value: number | null | undefined): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) {
    return 'Data não informada';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Data não informada';
  }
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatQuantity(value: number, unit: string | null): string {
  const formatted = Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return unit ? `${formatted} ${unit}` : formatted;
}

function getVariationBadge(item: ProductPriceVariation): {
  label: string;
  textColor: string;
  backgroundColor: string;
} {
  if (item.observationCount < 2 || item.variationPercent === null) {
    return {
      label: '1ª compra',
      textColor: colors.textSecondary,
      backgroundColor: colors.surfaceMuted,
    };
  }
  if (item.variationPercent > 0) {
    return {
      label: `↑ Subiu ${Math.abs(item.variationPercent).toFixed(1).replace('.', ',')}%`,
      textColor: colors.error,
      backgroundColor: colors.errorBackground,
    };
  }
  if (item.variationPercent < 0) {
    return {
      label: `↓ Caiu ${Math.abs(item.variationPercent).toFixed(1).replace('.', ',')}%`,
      textColor: colors.primary,
      backgroundColor: colors.primarySoft,
    };
  }
  return {
    label: 'Estável',
    textColor: colors.textSecondary,
    backgroundColor: colors.surfaceMuted,
  };
}

export function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const initialDate = useMemo(() => new Date(), []);
  const [selectedPeriod, setSelectedPeriod] = useState({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth() + 1,
  });
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);
  const [selectedProductForOffers, setSelectedProductForOffers] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['history', 'summary', selectedPeriod.year, selectedPeriod.month],
    queryFn: () => fetchMonthlySpending(selectedPeriod.year, selectedPeriod.month),
  });

  const receiptsQuery = useQuery({
    queryKey: ['history', 'receipts', selectedPeriod.year, selectedPeriod.month],
    queryFn: () =>
      fetchReceiptHistory({
        year: selectedPeriod.year,
        month: selectedPeriod.month,
        page: 0,
        size: 30,
      }),
  });

  const variationsQuery = useQuery({
    queryKey: ['history', 'variations'],
    queryFn: () => fetchPriceVariations(20),
  });

  const triggeredAlertsQuery = useQuery({
    queryKey: ['price-alerts', 'triggered'],
    queryFn: () => fetchPriceAlerts(true),
  });

  const dismissAlertMutation = useMutation({
    mutationFn: deletePriceAlert,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['price-alerts'] });
    },
  });

  const receiptDetailQuery = useQuery({
    queryKey: ['history', 'receipt-detail', selectedReceiptId],
    queryFn: () => fetchReceiptDetail(selectedReceiptId as string),
    enabled: Boolean(selectedReceiptId),
  });

  const isLoading = summaryQuery.isLoading || receiptsQuery.isLoading || variationsQuery.isLoading;
  const isRefreshing = summaryQuery.isRefetching || receiptsQuery.isRefetching || variationsQuery.isRefetching;
  const hasError = summaryQuery.isError || receiptsQuery.isError || variationsQuery.isError;

  const handleRefresh = useCallback(() => {
    void Promise.all([
      summaryQuery.refetch(),
      receiptsQuery.refetch(),
      variationsQuery.refetch(),
      triggeredAlertsQuery.refetch(),
    ]);
  }, [summaryQuery, receiptsQuery, variationsQuery, triggeredAlertsQuery]);

  const handlePreviousMonth = () => {
    setSelectedPeriod((prev) =>
      prev.month === 1 ? { year: prev.year - 1, month: 12 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setSelectedPeriod((prev) =>
      prev.month === 12 ? { year: prev.year + 1, month: 1 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const monthLabel = `${MONTH_NAMES[selectedPeriod.month - 1]} de ${selectedPeriod.year}`;
  const summary = summaryQuery.data;
  const receipts = receiptsQuery.data?.content ?? [];
  const variations = variationsQuery.data ?? [];
  const triggeredAlerts = triggeredAlertsQuery.data ?? [];
  const isMonthEmpty = !isLoading && !hasError && receipts.length === 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top + spacing.sm, spacing.md) },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.topHeader}>
          <BrandMark variant="inline" locationLabel="São Caetano do Sul" />
          <Text style={styles.pageTitle}>Histórico</Text>
          <Text style={styles.pageSubtitle}>São Caetano do Sul • Seus gastos e preços</Text>
        </View>

        <View style={styles.monthSelector}>
          <Pressable
            onPress={handlePreviousMonth}
            style={styles.monthButton}
            accessibilityRole="button"
            accessibilityLabel="Mês anterior"
          >
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.monthTitle}>{monthLabel}</Text>
          <Pressable
            onPress={handleNextMonth}
            style={styles.monthButton}
            accessibilityRole="button"
            accessibilityLabel="Próximo mês"
          >
            <Ionicons name="chevron-forward" size={22} color={colors.text} />
          </Pressable>
        </View>

        {isLoading ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.helperText}>Carregando seu histórico...</Text>
          </View>
        ) : hasError ? (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
            <Text style={styles.errorTitle}>Não foi possível carregar o histórico</Text>
            <Text style={styles.errorText}>Verifique sua conexão e tente atualizar novamente.</Text>
            <Pressable style={styles.retryButton} onPress={handleRefresh} accessibilityRole="button">
              <Text style={styles.retryButtonText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.heroCard}>
              <View pointerEvents="none" style={styles.heroCircleLarge} />
              <View pointerEvents="none" style={styles.heroCircleSmall} />
              <Text style={styles.heroLabel}>Total gasto no mês</Text>
              <Text style={styles.heroTotal}>{formatCurrency(summary?.totalSpent)}</Text>
              <View style={styles.heroPillsRow}>
                <View style={styles.heroPill}>
                  <Ionicons name="receipt-outline" size={15} color={colors.surface} />
                  <Text style={styles.heroPillText}>
                    {summary?.receiptCount ?? 0} {(summary?.receiptCount ?? 0) === 1 ? 'compra' : 'compras'}
                  </Text>
                </View>
                <View style={styles.heroPill}>
                  <Ionicons name="stats-chart-outline" size={15} color={colors.surface} />
                  <Text style={styles.heroPillText}>
                    Ticket médio {formatCurrency(summary?.averageTicket)}
                  </Text>
                </View>
              </View>
            </View>

            {triggeredAlerts.length > 0 ? (
              <View style={styles.alertsCard}>
                <View style={styles.alertsHeader}>
                  <Ionicons name="notifications" size={18} color={colors.secondaryDark} />
                  <Text style={styles.alertsTitle}>
                    Alertas de preço atingidos ({triggeredAlerts.length})
                  </Text>
                </View>
                {triggeredAlerts.map((alert) => {
                  const unitLabel = UNIT_LABELS[alert.baseUnit] ?? alert.baseUnit.toLowerCase();
                  return (
                    <View key={alert.id} style={styles.alertItemRow}>
                      <Pressable
                        style={styles.alertItemMain}
                        accessibilityRole="button"
                        onPress={() =>
                          setSelectedProductForOffers({
                            id: alert.canonicalProductId,
                            name: alert.canonicalProductName,
                          })
                        }
                      >
                        <Text style={styles.alertItemName} numberOfLines={1}>
                          {alert.canonicalProductName}
                        </Text>
                        <Text style={styles.alertItemMeta} numberOfLines={1}>
                          {formatCurrency(alert.currentBestNormalizedPrice)}/{unitLabel} em{' '}
                          {alert.currentBestStoreName ?? 'mercado'} (alvo{' '}
                          {formatCurrency(alert.targetNormalizedPrice)})
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remover alerta"
                        hitSlop={8}
                        onPress={() => dismissAlertMutation.mutate(alert.id)}
                      >
                        <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {summary && summary.byStore.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardHeaderTitle}>Distribuição por mercado</Text>
                  <Text style={styles.cardHeaderMeta}>
                    {summary.byStore.length} {summary.byStore.length === 1 ? 'mercado' : 'mercados'}
                  </Text>
                </View>

                <View style={styles.storesSection}>
                  {summary.byStore.map((store, idx) => {
                    const widthPct = Math.min(Math.max(store.percentageOfTotal, 0), 100);
                    const barColor = STORE_BAR_COLORS[idx % STORE_BAR_COLORS.length];
                    return (
                      <View key={store.storeId ?? store.storeName} style={styles.storeRow}>
                        <View style={styles.storeHeader}>
                          <Text style={styles.storeName} numberOfLines={1}>
                            {store.storeName}
                          </Text>
                          <Text style={styles.storeValue}>
                            <Text style={styles.storeValueBold}>{formatCurrency(store.totalSpent)}</Text>{' '}
                            ({store.percentageOfTotal.toFixed(0)}%)
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View
                            style={[
                              styles.barFill,
                              { width: `${widthPct}%`, backgroundColor: barColor },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionHeader}>Variação de Preços</Text>
                <Text style={styles.sectionHeaderLink}>Toque para comparar</Text>
              </View>
              {variations.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.helperText}>
                    Confirme notinhas com produtos vinculados ao catálogo para acompanhar a variação de preço.
                  </Text>
                </View>
              ) : (
                variations.map((item) => {
                  const badge = getVariationBadge(item);
                  const unitLabel = UNIT_LABELS[item.baseUnit] ?? item.baseUnit.toLowerCase();
                  return (
                    <Pressable
                      key={item.canonicalProductId}
                      style={({ pressed }) => [
                        styles.variationCard,
                        pressed && { opacity: 0.84 },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Comparar ofertas de ${item.canonicalProductName}`}
                      onPress={() =>
                        setSelectedProductForOffers({
                          id: item.canonicalProductId,
                          name: item.canonicalProductName,
                        })
                      }
                    >
                      <View style={styles.variationLeft}>
                        <Text style={styles.variationTitle} numberOfLines={1}>
                          {item.canonicalProductName}
                        </Text>
                        <Text style={styles.variationMeta} numberOfLines={1}>
                          {item.latestStoreName} • {item.latestVariantName}
                        </Text>
                        <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
                          <Text style={[styles.badgeText, { color: badge.textColor }]}>
                            {badge.label}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.variationRight}>
                        <Text style={styles.variationPrice}>
                          {formatCurrency(item.latestNormalizedPrice)}
                          <Text style={styles.variationUnit}>/{unitLabel}</Text>
                        </Text>
                        <View style={styles.compareHintRow}>
                          <Text style={styles.compareHintText}>Ver ofertas</Text>
                          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                        </View>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>

            {isMonthEmpty ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons name="receipt-outline" size={32} color={colors.primary} />
                </View>
                <Text style={styles.emptyTitle}>Nenhuma compra neste mês</Text>
                <Text style={styles.emptyText}>
                  Escaneie uma notinha fiscal para acompanhar seus gastos e descobrir onde cada produto está mais barato.
                </Text>
                <Pressable
                  style={styles.primaryButton}
                  onPress={() => navigation.navigate('Scan')}
                  accessibilityRole="button"
                >
                  <Ionicons name="scan-outline" size={20} color={colors.surface} />
                  <Text style={styles.primaryButtonText}>Escanear primeira notinha</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionHeader}>Notinhas do Mês</Text>
                  <Text style={styles.sectionHeaderHint}>Toque para ver</Text>
                </View>
                {receipts.map((receipt: ReceiptSummary, idx) => {
                  const isAlternate = idx % 2 === 1;
                  return (
                    <Pressable
                      key={receipt.id}
                      style={styles.receiptCard}
                      onPress={() => setSelectedReceiptId(receipt.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir detalhes da compra em ${receipt.storeName ?? 'mercado'}`}
                    >
                      <View
                        style={[
                          styles.receiptIconSquare,
                          {
                            backgroundColor: isAlternate
                              ? colors.secondarySoft
                              : colors.primarySoft,
                          },
                        ]}
                      >
                        <Ionicons
                          name="receipt-outline"
                          size={22}
                          color={isAlternate ? colors.secondaryDark : colors.primary}
                        />
                      </View>
                      <View style={styles.receiptMain}>
                        <Text style={styles.receiptStore} numberOfLines={1}>
                          {receipt.storeName ?? 'Mercado não informado'}
                        </Text>
                        <Text style={styles.receiptMeta}>
                          {formatDate(receipt.purchasedAt)} • {receipt.itemsCount}{' '}
                          {receipt.itemsCount === 1 ? 'item' : 'itens'}
                        </Text>
                      </View>
                      <View style={styles.receiptRight}>
                        <Text style={styles.receiptTotal}>{formatCurrency(receipt.totalAmount)}</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedReceiptId)}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedReceiptId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detalhes da notinha</Text>
              <Pressable
                onPress={() => setSelectedReceiptId(null)}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel="Fechar detalhes"
              >
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>

            {receiptDetailQuery.isLoading ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.helperText}>Carregando itens...</Text>
              </View>
            ) : receiptDetailQuery.isError || !receiptDetailQuery.data ? (
              <View style={styles.modalLoading}>
                <Text style={styles.errorText}>Não foi possível carregar os detalhes desta notinha.</Text>
              </View>
            ) : (
              <ScrollView contentContainerStyle={styles.modalBody}>
                <View style={styles.detailSummary}>
                  <Text style={styles.detailStore}>
                    {receiptDetailQuery.data.storeName ?? 'Mercado não informado'}
                  </Text>
                  <Text style={styles.detailMeta}>
                    Data: {formatDate(receiptDetailQuery.data.purchasedAt)}
                  </Text>
                  <Text style={styles.detailTotal}>
                    Total: {formatCurrency(receiptDetailQuery.data.totalAmount)}
                  </Text>
                </View>

                <Text style={styles.cardHeaderTitle}>
                  Itens ({receiptDetailQuery.data.items.length})
                </Text>
                {receiptDetailQuery.data.items.map((item) => (
                  <View key={item.id} style={styles.detailItemRow}>
                    <View style={styles.detailItemMain}>
                      <Text style={styles.detailItemName}>
                        {item.productVariantName ?? item.rawDescription}
                      </Text>
                      <Text style={styles.detailItemMeta}>
                        {formatQuantity(item.quantity, item.unit)} × {formatCurrency(item.unitPrice)}
                      </Text>
                      {item.discount > 0 ? (
                        <Text style={styles.discountText}>
                          Desconto: -{formatCurrency(item.discount)}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.detailItemTotal}>{formatCurrency(item.totalPrice)}</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      <ProductOffersModal
        visible={Boolean(selectedProductForOffers)}
        canonicalProductId={selectedProductForOffers?.id ?? null}
        productName={selectedProductForOffers?.name}
        onClose={() => setSelectedProductForOffers(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  topHeader: {
    gap: 2,
  },
  pageTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.heading,
    letterSpacing: -0.5,
    marginTop: spacing.xs,
  },
  pageSubtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    ...shadows.card,
  },
  monthButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  monthTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  centeredBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  helperText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.elevated,
  },
  heroCircleLarge: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroCircleSmall: {
    position: 'absolute',
    bottom: -45,
    right: 45,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  heroLabel: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
  },
  heroTotal: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: 38,
    letterSpacing: -0.8,
  },
  heroPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 6,
    paddingVertical: 8,
  },
  heroPillText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  alertsCard: {
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  alertsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alertsTitle: {
    color: colors.secondaryDark,
    fontFamily: fonts.extraBold,
    fontSize: typography.body,
  },
  alertItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
  },
  alertItemMain: {
    flex: 1,
    gap: 2,
  },
  alertItemName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  alertItemMeta: {
    color: colors.primaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md + 2,
    gap: spacing.sm + 4,
    ...shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardHeaderTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle - 1,
  },
  cardHeaderMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  storesSection: {
    gap: spacing.sm + 4,
  },
  storeRow: {
    gap: 6,
  },
  storeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  storeName: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  storeValue: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  storeValueBold: {
    color: colors.text,
    fontFamily: fonts.bold,
  },
  barTrack: {
    height: 10,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  section: {
    gap: spacing.sm + 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  sectionHeader: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.title - 2,
  },
  sectionHeaderLink: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  sectionHeaderHint: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  variationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  variationLeft: {
    flex: 1,
    gap: 3,
  },
  variationTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  variationMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    marginTop: 4,
  },
  badgeText: {
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  variationPrice: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 1,
  },
  variationUnit: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  variationRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  compareHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  compareHintText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
    ...shadows.card,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
    textAlign: 'center',
  },
  emptyText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    minHeight: 52,
    borderRadius: radius.md,
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  receiptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 4,
    ...shadows.card,
  },
  receiptIconSquare: {
    width: 46,
    height: 46,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptMain: {
    flex: 1,
    gap: 2,
  },
  receiptStore: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  receiptMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  receiptRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  receiptTotal: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  errorCard: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  errorTitle: {
    color: colors.error,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
    textAlign: 'center',
  },
  errorText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.md + 4,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm + 4,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  modalTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.title - 2,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  modalLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  modalBody: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  detailSummary: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
    marginBottom: spacing.xs,
  },
  detailStore: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  detailMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  detailTotal: {
    color: colors.primary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
    marginTop: 2,
  },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  detailItemMain: {
    flex: 1,
    gap: 2,
  },
  detailItemName: {
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
  },
  detailItemMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  discountText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  detailItemTotal: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
});
