import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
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
import {
  fetchMonthlySpending,
  fetchPriceVariations,
  fetchReceiptDetail,
  fetchReceiptHistory,
  type BaseUnit,
  type ProductPriceVariation,
  type ReceiptSummary,
} from '../api/historyApi';
import type { RootTabParamList } from '../navigation/types';
import { colors, radius, spacing, typography } from '../theme/tokens';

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
      backgroundColor: colors.background,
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
      backgroundColor: colors.successBackground,
    };
  }
  return {
    label: 'Estável',
    textColor: colors.textSecondary,
    backgroundColor: colors.background,
  };
}

export function HistoryScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const initialDate = useMemo(() => new Date(), []);
  const [selectedPeriod, setSelectedPeriod] = useState({
    year: initialDate.getFullYear(),
    month: initialDate.getMonth() + 1,
  });
  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(null);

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

  const receiptDetailQuery = useQuery({
    queryKey: ['history', 'receipt-detail', selectedReceiptId],
    queryFn: () => fetchReceiptDetail(selectedReceiptId as string),
    enabled: Boolean(selectedReceiptId),
  });

  const isLoading = summaryQuery.isLoading || receiptsQuery.isLoading || variationsQuery.isLoading;
  const isRefreshing = summaryQuery.isRefetching || receiptsQuery.isRefetching || variationsQuery.isRefetching;
  const hasError = summaryQuery.isError || receiptsQuery.isError || variationsQuery.isError;

  const handleRefresh = useCallback(() => {
    void Promise.all([summaryQuery.refetch(), receiptsQuery.refetch(), variationsQuery.refetch()]);
  }, [summaryQuery, receiptsQuery, variationsQuery]);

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
  const isMonthEmpty = !isLoading && !hasError && receipts.length === 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
      >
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
            <Ionicons name="alert-circle-outline" size={24} color={colors.error} />
            <Text style={styles.errorTitle}>Não foi possível carregar o histórico</Text>
            <Text style={styles.errorText}>Verifique sua conexão e tente atualizar novamente.</Text>
            <Pressable style={styles.retryButton} onPress={handleRefresh} accessibilityRole="button">
              <Text style={styles.retryButtonText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Resumo Mensal</Text>
              <Text style={styles.totalAmount}>{formatCurrency(summary?.totalSpent)}</Text>
              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Compras</Text>
                  <Text style={styles.metricValue}>{summary?.receiptCount ?? 0}</Text>
                </View>
                <View style={styles.metricDivider} />
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>Ticket médio</Text>
                  <Text style={styles.metricValue}>{formatCurrency(summary?.averageTicket)}</Text>
                </View>
              </View>

              {summary && summary.byStore.length > 0 ? (
                <View style={styles.storesSection}>
                  <Text style={styles.subsectionTitle}>Distribuição por mercado</Text>
                  {summary.byStore.map((store) => {
                    const widthPct = Math.min(Math.max(store.percentageOfTotal, 0), 100);
                    return (
                      <View key={store.storeId ?? store.storeName} style={styles.storeRow}>
                        <View style={styles.storeHeader}>
                          <Text style={styles.storeName} numberOfLines={1}>
                            {store.storeName}
                          </Text>
                          <Text style={styles.storeValue}>
                            {formatCurrency(store.totalSpent)} ({store.percentageOfTotal.toFixed(0)}%)
                          </Text>
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barFill, { width: `${widthPct}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>

            {isMonthEmpty ? (
              <View style={styles.emptyCard}>
                <Ionicons name="receipt-outline" size={36} color={colors.primary} />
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
                <Text style={styles.sectionHeader}>Notinhas do Mês</Text>
                {receipts.map((receipt: ReceiptSummary) => (
                  <Pressable
                    key={receipt.id}
                    style={styles.receiptCard}
                    onPress={() => setSelectedReceiptId(receipt.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Abrir detalhes da compra em ${receipt.storeName ?? 'mercado'}`}
                  >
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
                      <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionHeader}>Variação de Preços</Text>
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
                    <View key={item.canonicalProductId} style={styles.variationCard}>
                      <View style={styles.variationTopRow}>
                        <Text style={styles.variationTitle} numberOfLines={1}>
                          {item.canonicalProductName}
                        </Text>
                        <View style={[styles.badge, { backgroundColor: badge.backgroundColor }]}>
                          <Text style={[styles.badgeText, { color: badge.textColor }]}>{badge.label}</Text>
                        </View>
                      </View>
                      <Text style={styles.variationPrice}>
                        {formatCurrency(item.latestNormalizedPrice)}/{unitLabel}
                      </Text>
                      <Text style={styles.variationMeta} numberOfLines={1}>
                        {item.latestStoreName} • {item.latestVariantName}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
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
                <Ionicons name="close" size={24} color={colors.text} />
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

                <Text style={styles.subsectionTitle}>Itens ({receiptDetailQuery.data.items.length})</Text>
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
                        <Text style={styles.discountText}>Desconto: -{formatCurrency(item.discount)}</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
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
    fontSize: typography.title - 2,
    fontWeight: '700',
  },
  centeredBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: typography.body - 1,
    lineHeight: 22,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sectionHeader: {
    color: colors.text,
    fontSize: typography.title - 2,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  subsectionTitle: {
    color: colors.text,
    fontSize: typography.caption + 1,
    fontWeight: '700',
  },
  totalAmount: {
    color: colors.text,
    fontSize: typography.heading,
    fontWeight: '800',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: 1,
    height: 30,
    backgroundColor: colors.border,
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  metricValue: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  storesSection: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  storeRow: {
    gap: 4,
  },
  storeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  storeName: {
    flex: 1,
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  storeValue: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  barTrack: {
    height: 8,
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: typography.title - 2,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: typography.body - 1,
    lineHeight: 22,
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 4,
    borderRadius: radius.sm,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  receiptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  receiptMain: {
    flex: 1,
    gap: 2,
  },
  receiptStore: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  receiptMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  receiptRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  receiptTotal: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  variationCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  variationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  variationTitle: {
    flex: 1,
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  badgeText: {
    fontSize: typography.caption - 1,
    fontWeight: '700',
  },
  variationPrice: {
    color: colors.primary,
    fontSize: typography.body + 1,
    fontWeight: '800',
  },
  variationMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  errorCard: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  errorTitle: {
    color: colors.error,
    fontSize: typography.body + 1,
    fontWeight: '700',
    textAlign: 'center',
  },
  errorText: {
    color: colors.textSecondary,
    fontSize: typography.body - 1,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  retryButtonText: {
    color: colors.surface,
    fontWeight: '700',
    fontSize: typography.caption + 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  modalTitle: {
    color: colors.text,
    fontSize: typography.title - 2,
    fontWeight: '700',
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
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
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  detailStore: {
    color: colors.text,
    fontSize: typography.body + 1,
    fontWeight: '700',
  },
  detailMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  detailTotal: {
    color: colors.primary,
    fontSize: typography.title - 2,
    fontWeight: '800',
    marginTop: 2,
  },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  detailItemMain: {
    flex: 1,
    gap: 2,
  },
  detailItemName: {
    color: colors.text,
    fontSize: typography.body - 1,
    fontWeight: '600',
  },
  detailItemMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  discountText: {
    color: colors.primary,
    fontSize: typography.caption - 1,
    fontWeight: '600',
  },
  detailItemTotal: {
    color: colors.text,
    fontSize: typography.body - 1,
    fontWeight: '700',
  },
});
