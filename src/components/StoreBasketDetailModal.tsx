import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { getCatalogProductDetail } from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import {
  type OptimizedItemBreakdown,
  type PriceFreshness,
  recordManualPrice,
  type StoreOptimizationOption,
} from '../api/pricingApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface StoreBasketDetailModalProps {
  visible: boolean;
  store: StoreOptimizationOption | null;
  onClose: () => void;
  onOpenReviews?: (storeId: string, storeName: string) => void;
  onPriceRecorded?: () => void;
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

function parsePriceInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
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
      return {
        label: ageText || 'Recente',
        bg: colors.primarySoft,
        fg: colors.primary,
      };
    case 'MEDIUM':
      return {
        label: ageText || 'Moderado',
        bg: colors.surfaceMuted,
        fg: colors.textSecondary,
      };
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

function getPreferenceModeLabel(mode: OptimizedItemBreakdown['preferenceMode']): string {
  switch (mode) {
    case 'SPECIFIC_VARIANT':
      return 'Produto exato';
    case 'SPECIFIC_BRANDS':
      return 'Marcas preferidas';
    case 'CHEAPEST':
    default:
      return 'Menor preço';
  }
}

export function StoreBasketDetailModal({
  visible,
  store,
  onClose,
  onOpenReviews,
  onPriceRecorded,
}: StoreBasketDetailModalProps) {
  const queryClient = useQueryClient();
  const [editingItem, setEditingItem] = useState<OptimizedItemBreakdown | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [promo, setPromo] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setEditingItem(null);
      setSelectedVariantId(null);
      setPriceInput('');
      setPromo(false);
      setFormError(null);
      setSuccessMessage(null);
    }
  }, [visible]);

  const productDetailQuery = useQuery({
    queryKey: ['catalog-product-detail', editingItem?.canonicalProductId],
    queryFn: () => getCatalogProductDetail(editingItem!.canonicalProductId),
    enabled: visible && Boolean(editingItem),
  });

  useEffect(() => {
    if (!editingItem) {
      return;
    }
    const variants = productDetailQuery.data?.variants ?? [];
    if (variants.length === 0) {
      return;
    }
    if (selectedVariantId && variants.some((v) => v.id === selectedVariantId)) {
      return;
    }
    if (editingItem.matchedVariantId && variants.some((v) => v.id === editingItem.matchedVariantId)) {
      setSelectedVariantId(editingItem.matchedVariantId);
    } else {
      setSelectedVariantId(variants[0].id);
    }
  }, [editingItem, productDetailQuery.data, selectedVariantId]);

  const recordMutation = useMutation({
    mutationFn: recordManualPrice,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['optimize-list'] });
      void queryClient.invalidateQueries({ queryKey: ['product-offers'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      const productName = editingItem?.canonicalProductName ?? 'Produto';
      setEditingItem(null);
      setSelectedVariantId(null);
      setPriceInput('');
      setPromo(false);
      setFormError(null);
      setSuccessMessage(`Preço de ${productName} atualizado! Ranking recalculado.`);
      onPriceRecorded?.();
    },
    onError: (error) => {
      setFormError(
        error instanceof ApiError
          ? error.fieldErrors[0]?.message ?? error.message
          : 'Não foi possível salvar o preço.'
      );
    },
  });

  function openQuickPriceEditor(item: OptimizedItemBreakdown) {
    setSuccessMessage(null);
    setFormError(null);
    setEditingItem(item);
    setSelectedVariantId(item.matchedVariantId ?? null);
    setPriceInput(
      item.packagePrice !== null && item.packagePrice !== undefined
        ? item.packagePrice.toFixed(2).replace('.', ',')
        : ''
    );
    setPromo(item.promo);
  }

  function handleSaveManualPrice() {
    if (!store || !editingItem) {
      return;
    }
    if (!selectedVariantId) {
      setFormError('Selecione a marca/embalagem do produto.');
      return;
    }
    const parsedPrice = parsePriceInput(priceInput);
    if (parsedPrice === null) {
      setFormError('Informe um preço válido maior que zero (ex.: 27,90).');
      return;
    }
    setFormError(null);
    recordMutation.mutate({
      storeId: store.storeId,
      productVariantId: selectedVariantId,
      price: parsedPrice,
      promo,
    });
  }

  const variants = productDetailQuery.data?.variants ?? [];

  return (
    <Modal
      visible={visible && Boolean(store)}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (editingItem) {
          setEditingItem(null);
        } else {
          onClose();
        }
      }}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {editingItem ? 'Informar preço atual' : store?.storeName ?? 'Detalhes da cesta'}
              </Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {editingItem
                  ? `${editingItem.canonicalProductName} • ${store?.storeName ?? ''}`
                  : store?.address ?? ''}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editingItem ? 'Voltar para lista de itens' : 'Fechar detalhes'}
              style={styles.closeButton}
              onPress={() => {
                if (editingItem) {
                  setEditingItem(null);
                  setFormError(null);
                } else {
                  onClose();
                }
              }}
            >
              <Ionicons
                name={editingItem ? 'arrow-back' : 'close'}
                size={22}
                color={colors.text}
              />
            </Pressable>
          </View>

          {store && editingItem ? (
            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.editorCard}>
                <Text style={styles.editorLabel}>Qual marca / embalagem?</Text>
                {productDetailQuery.isLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} style={styles.inlineLoader} />
                ) : productDetailQuery.isError ? (
                  <Text style={styles.errorText}>
                    Não foi possível carregar as variantes deste produto.
                  </Text>
                ) : variants.length === 0 ? (
                  <Text style={styles.mutedText}>
                    Nenhuma embalagem cadastrada para este produto ainda.
                  </Text>
                ) : (
                  <View style={styles.variantList}>
                    {variants.map((variant) => {
                      const active = selectedVariantId === variant.id;
                      return (
                        <Pressable
                          key={variant.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: active }}
                          style={[styles.variantChip, active && styles.variantChipActive]}
                          onPress={() => setSelectedVariantId(variant.id)}
                        >
                          <View style={styles.variantChipText}>
                            <Text
                              style={[
                                styles.variantName,
                                active && styles.variantNameActive,
                              ]}
                              numberOfLines={1}
                            >
                              {variant.variantName}
                            </Text>
                            <Text style={styles.variantMeta}>
                              {variant.brand} • {variant.packageQuantity} {variant.packageUnit}
                            </Text>
                          </View>
                          <Ionicons
                            name={active ? 'checkmark-circle' : 'ellipse-outline'}
                            size={20}
                            color={active ? colors.primary : colors.borderStrong}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.editorLabel}>Preço da embalagem (R$)</Text>
                  <TextInput
                    style={styles.priceInput}
                    value={priceInput}
                    onChangeText={setPriceInput}
                    keyboardType="decimal-pad"
                    placeholder="Ex.: 27,90"
                    placeholderTextColor={colors.textMuted}
                    editable={!recordMutation.isPending}
                  />
                </View>

                <View style={styles.promoRow}>
                  <View style={styles.promoTextGroup}>
                    <Text style={styles.editorLabel}>Está em promoção?</Text>
                    <Text style={styles.mutedText}>
                      Ajuda a comunidade a identificar ofertas de hoje
                    </Text>
                  </View>
                  <Switch
                    value={promo}
                    onValueChange={setPromo}
                    trackColor={{ false: colors.borderStrong, true: colors.primaryMuted }}
                    thumbColor={promo ? colors.primary : colors.surface}
                    disabled={recordMutation.isPending}
                  />
                </View>

                {formError ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
                    <Text style={styles.errorText}>{formError}</Text>
                  </View>
                ) : null}

                <View style={styles.editorActions}>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.cancelButton}
                    onPress={() => {
                      setEditingItem(null);
                      setFormError(null);
                    }}
                    disabled={recordMutation.isPending}
                  >
                    <Text style={styles.cancelButtonText}>Cancelar</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.saveButton,
                      (pressed || recordMutation.isPending) && styles.pressed,
                    ]}
                    onPress={handleSaveManualPrice}
                    disabled={recordMutation.isPending || variants.length === 0}
                  >
                    {recordMutation.isPending ? (
                      <ActivityIndicator color={colors.surface} />
                    ) : (
                      <Text style={styles.saveButtonText}>Salvar preço</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          ) : store ? (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Subtotal dos itens</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(store.itemsSubtotal)}</Text>
                </View>
                {store.distanceKm !== null && store.distanceKm !== undefined ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>
                      Deslocamento ({store.roundTripDistanceKm?.toFixed(1).replace('.', ',') ?? store.distanceKm.toFixed(1).replace('.', ',')} km ida e volta)
                    </Text>
                    <Text style={styles.summaryValue}>{formatCurrency(store.travelCost)}</Text>
                  </View>
                ) : null}
                {store.timeCost > 0 ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>
                      Custo de tempo (~{store.estimatedRoundTripMinutes ?? 0} min)
                    </Text>
                    <Text style={styles.summaryValue}>{formatCurrency(store.timeCost)}</Text>
                  </View>
                ) : null}
                <View style={styles.summaryDivider} />
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryTotalLabel}>Custo efetivo total</Text>
                  <Text style={styles.summaryTotalValue}>
                    {formatCurrency(store.effectiveCost)}
                  </Text>
                </View>
              </View>

              {onOpenReviews ? (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.reviewBannerButton, pressed && styles.pressed]}
                  onPress={() => onOpenReviews(store.storeId, store.storeName)}
                >
                  <Ionicons name="star" size={16} color={colors.secondary} />
                  <Text style={styles.reviewBannerText}>
                    {store.ratingsCount && store.averageRating !== null && store.averageRating !== undefined
                      ? `${store.averageRating.toFixed(1).replace('.', ',')} (${store.ratingsCount} ${
                          store.ratingsCount === 1 ? 'avaliação' : 'avaliações'
                        }) • Ver ou avaliar`
                      : 'Avaliar este mercado'}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.secondaryDark} />
                </Pressable>
              ) : null}

              {successMessage ? (
                <View style={styles.successBox}>
                  <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
                  <Text style={styles.successText}>{successMessage}</Text>
                </View>
              ) : null}

              <Text style={styles.itemsSectionTitle}>
                Itens da lista ({store.items.length})
              </Text>

              {store.items.map((item) => {
                const freshnessBadge =
                  item.status === 'MATCHED'
                    ? getFreshnessBadge(item.freshness, item.ageInDays)
                    : null;

                return (
                  <View key={item.shoppingListItemId} style={styles.itemCard}>
                    <View style={styles.itemTop}>
                      <View style={styles.itemMain}>
                        <Text style={styles.itemTitle} numberOfLines={2}>
                          {item.canonicalProductName}
                        </Text>
                        <Text style={styles.itemMeta}>
                          {formatQuantity(item.desiredQuantity, item.desiredUnit)} •{' '}
                          {getPreferenceModeLabel(item.preferenceMode)}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.itemPrice,
                          item.status === 'UNAVAILABLE' && styles.itemPriceMuted,
                        ]}
                      >
                        {item.status === 'UNAVAILABLE'
                          ? '—'
                          : formatCurrency(item.calculatedPrice)}
                      </Text>
                    </View>

                    {item.status === 'MATCHED' && item.matchedVariantName ? (
                      <Text style={styles.variantSummary} numberOfLines={1}>
                        {item.matchedVariantName}
                        {item.matchedBrand ? ` (${item.matchedBrand})` : ''}
                      </Text>
                    ) : null}

                    <View style={styles.badgesRow}>
                      {item.status === 'MATCHED' ? (
                        <>
                          {freshnessBadge ? (
                            <View style={[styles.pill, { backgroundColor: freshnessBadge.bg }]}>
                              <Text style={[styles.pillText, { color: freshnessBadge.fg }]}>
                                {freshnessBadge.label}
                              </Text>
                            </View>
                          ) : null}
                          {item.promo ? (
                            <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
                              <Text style={[styles.pillText, { color: colors.secondaryDark }]}>
                                Promoção
                              </Text>
                            </View>
                          ) : null}
                        </>
                      ) : item.status === 'ESTIMATED' ? (
                        <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
                          <Text style={[styles.pillText, { color: colors.secondaryDark }]}>
                            Estimado (média regional)
                          </Text>
                        </View>
                      ) : (
                        <View style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
                          <Text style={[styles.pillText, { color: colors.textSecondary }]}>
                            Sem preço na região
                          </Text>
                        </View>
                      )}
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.manualPriceButton, pressed && styles.pressed]}
                      onPress={() => openQuickPriceEditor(item)}
                    >
                      <Ionicons name="create-outline" size={16} color={colors.primary} />
                      <Text style={styles.manualPriceButtonText}>
                        {item.status === 'MATCHED' ? 'Atualizar preço' : 'Informar preço atual'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: spacing.md,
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
    gap: spacing.sm + 4,
    paddingBottom: spacing.xl,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 4,
    ...shadows.card,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryLabel: {
    flex: 1,
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  summaryValue: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  summaryTotalLabel: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  summaryTotalValue: {
    color: colors.primary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  reviewBannerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  reviewBannerText: {
    flex: 1,
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  itemsSectionTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle - 1,
    marginTop: spacing.xs,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 2,
    ...shadows.card,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  itemMain: {
    flex: 1,
    gap: 2,
  },
  itemTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  itemMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  itemPrice: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle,
  },
  itemPriceMuted: {
    color: colors.textMuted,
  },
  variantSummary: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: 2,
  },
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  manualPriceButton: {
    marginTop: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    minHeight: 42,
    paddingHorizontal: spacing.md,
  },
  manualPriceButtonText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  editorCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    ...shadows.card,
  },
  editorLabel: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  mutedText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  inlineLoader: {
    marginVertical: spacing.sm,
  },
  variantList: {
    gap: spacing.xs + 2,
  },
  variantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 52,
  },
  variantChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  variantChipText: {
    flex: 1,
    gap: 1,
  },
  variantName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  variantNameActive: {
    color: colors.primaryDark,
  },
  variantMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  fieldGroup: {
    gap: 6,
  },
  priceInput: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 52,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
    color: colors.text,
  },
  promoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  promoTextGroup: {
    flex: 1,
    gap: 2,
  },
  editorActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  cancelButtonText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  saveButton: {
    flex: 1.4,
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  successText: {
    flex: 1,
    color: colors.primaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.sm + 4,
  },
  errorText: {
    flex: 1,
    color: colors.error,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  pressed: {
    opacity: 0.84,
  },
});
