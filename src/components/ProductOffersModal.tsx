import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { BaseUnit } from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import { createPriceAlert } from '../api/insightsApi';
import {
  fetchProductOffers,
  type PriceFreshness,
  type PriceSource,
} from '../api/pricingApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface ProductOffersModalProps {
  visible: boolean;
  canonicalProductId: string | null;
  productName?: string;
  onClose: () => void;
}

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

function getSourceLabel(source: PriceSource): string {
  switch (source) {
    case 'RECEIPT_SCAN':
      return 'Notinha';
    case 'MANUAL':
      return 'Manual';
    case 'FLYER_OCR':
      return 'Encarte';
    case 'EXTERNAL_API':
    default:
      return 'API';
  }
}

function getFreshnessBadge(
  freshness: PriceFreshness,
  ageInDays: number
): { label: string; bg: string; fg: string } {
  const ageText = ageInDays <= 0 ? 'Hoje' : ageInDays === 1 ? 'Ontem' : `Há ${ageInDays} dias`;
  switch (freshness) {
    case 'HIGH':
      return { label: ageText, bg: colors.primarySoft, fg: colors.primary };
    case 'MEDIUM':
      return { label: ageText, bg: colors.surfaceMuted, fg: colors.textSecondary };
    case 'LOW':
      return {
        label: `Antigo • ${ageText.toLowerCase()}`,
        bg: colors.secondarySoft,
        fg: colors.secondaryDark,
      };
    case 'EXPIRED':
    default:
      return {
        label: `Vencido • ${ageText.toLowerCase()}`,
        bg: colors.errorBackground,
        fg: colors.error,
      };
  }
}

export function ProductOffersModal({
  visible,
  canonicalProductId,
  productName,
  onClose,
}: ProductOffersModalProps) {
  const queryClient = useQueryClient();
  const [alertFormOpen, setAlertFormOpen] = useState(false);
  const [targetPriceInput, setTargetPriceInput] = useState('');
  const [alertFeedback, setAlertFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!visible) {
      setAlertFormOpen(false);
      setTargetPriceInput('');
      setAlertFeedback(null);
    }
  }, [visible]);

  const offersQuery = useQuery({
    queryKey: ['product-offers', canonicalProductId],
    queryFn: () => fetchProductOffers(canonicalProductId as string),
    enabled: visible && Boolean(canonicalProductId),
  });

  const alertMutation = useMutation({
    mutationFn: createPriceAlert,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['price-alerts'] });
      setAlertFormOpen(false);
      setAlertFeedback({
        type: 'success',
        text: 'Alerta salvo! Avisaremos no Histórico quando atingir esse preço.',
      });
    },
    onError: (error) => {
      setAlertFeedback({
        type: 'error',
        text:
          error instanceof ApiError
            ? error.fieldErrors[0]?.message ?? error.message
            : 'Não foi possível criar o alerta.',
      });
    },
  });

  const data = offersQuery.data;
  const unitLabel = data ? UNIT_LABELS[data.baseUnit] ?? data.baseUnit.toLowerCase() : 'un';

  function openAlertForm() {
    setAlertFeedback(null);
    if (data?.lowestNormalizedPrice !== null && data?.lowestNormalizedPrice !== undefined) {
      const suggested = Math.max(0.01, Math.round(data.lowestNormalizedPrice * 0.9 * 100) / 100);
      setTargetPriceInput(suggested.toFixed(2).replace('.', ','));
    }
    setAlertFormOpen(true);
  }

  function handleSaveAlert() {
    if (!canonicalProductId) {
      return;
    }
    const parsed = Number(targetPriceInput.trim().replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setAlertFeedback({ type: 'error', text: 'Informe um preço-alvo maior que zero.' });
      return;
    }
    setAlertFeedback(null);
    alertMutation.mutate({
      canonicalProductId,
      targetNormalizedPrice: Math.round(parsed * 100) / 100,
    });
  }

  return (
    <Modal
      visible={visible && Boolean(canonicalProductId)}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerEyebrow}>Onde está mais barato?</Text>
              <Text style={styles.headerTitle} numberOfLines={2}>
                {data?.canonicalProductName ?? productName ?? 'Comparar ofertas'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar comparador"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {offersQuery.isLoading ? (
            <View style={styles.centeredBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.helperText}>Buscando ofertas em São Caetano do Sul...</Text>
            </View>
          ) : offersQuery.isError ? (
            <View style={styles.centeredBox}>
              <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
              <Text style={styles.errorText}>
                {offersQuery.error instanceof ApiError
                  ? offersQuery.error.message
                  : 'Não foi possível carregar as ofertas deste produto.'}
              </Text>
            </View>
          ) : !data || data.offers.length === 0 ? (
            <View style={styles.centeredBox}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="pricetags-outline" size={28} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>Nenhuma oferta recente</Text>
              <Text style={styles.helperText}>
                Escaneie uma notinha ou informe o preço em algum mercado para começar a comparar.
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
              {data.lowestNormalizedPrice !== null ? (
                <View style={styles.bestBanner}>
                  <View style={styles.bestBannerText}>
                    <Text style={styles.bestBannerLabel}>Menor preço encontrado</Text>
                    <Text style={styles.bestBannerValue}>
                      {formatCurrency(data.lowestNormalizedPrice)}
                      <Text style={styles.bestBannerUnit}>/{unitLabel}</Text>
                    </Text>
                  </View>
                  <View style={styles.bestBannerBadge}>
                    <Text style={styles.bestBannerBadgeText}>
                      {data.offersCount} {data.offersCount === 1 ? 'oferta' : 'ofertas'}
                    </Text>
                  </View>
                </View>
              ) : null}

              {!alertFormOpen ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.alertToggleButton}
                  onPress={openAlertForm}
                >
                  <Ionicons name="notifications-outline" size={18} color={colors.tertiary} />
                  <Text style={styles.alertToggleText}>Avise-me se baixar</Text>
                </Pressable>
              ) : (
                <View style={styles.alertFormCard}>
                  <Text style={styles.alertFormTitle}>
                    Preço-alvo por {unitLabel} (R$)
                  </Text>
                  <View style={styles.alertFormRow}>
                    <TextInput
                      style={styles.alertInput}
                      value={targetPriceInput}
                      onChangeText={setTargetPriceInput}
                      keyboardType="decimal-pad"
                      placeholder="Ex.: 4,50"
                      placeholderTextColor={colors.textMuted}
                      editable={!alertMutation.isPending}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={alertMutation.isPending}
                      style={styles.alertSaveBtn}
                      onPress={handleSaveAlert}
                    >
                      {alertMutation.isPending ? (
                        <ActivityIndicator size="small" color={colors.surface} />
                      ) : (
                        <Text style={styles.alertSaveText}>Salvar alerta</Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              )}

              {alertFeedback ? (
                <View
                  style={[
                    styles.alertFeedbackBox,
                    alertFeedback.type === 'success'
                      ? styles.alertFeedbackSuccess
                      : styles.alertFeedbackError,
                  ]}
                >
                  <Text
                    style={[
                      styles.alertFeedbackText,
                      alertFeedback.type === 'success'
                        ? { color: colors.primaryDark }
                        : { color: colors.error },
                    ]}
                  >
                    {alertFeedback.text}
                  </Text>
                </View>
              ) : null}

              {data.offers.map((offer, index) => {
                const isBest = index === 0;
                const freshnessBadge = getFreshnessBadge(offer.freshness, offer.ageInDays);
                return (
                  <View
                    key={offer.id}
                    style={[styles.offerCard, isBest && styles.offerCardBest]}
                  >
                    <View style={styles.offerTop}>
                      <View style={styles.offerMain}>
                        <View style={styles.offerStoreRow}>
                          {isBest ? (
                            <View style={styles.cheapestPill}>
                              <Text style={styles.cheapestPillText}>Menor preço</Text>
                            </View>
                          ) : null}
                          <Text style={styles.offerStore} numberOfLines={1}>
                            {offer.storeName}
                          </Text>
                        </View>
                        <Text style={styles.offerVariant} numberOfLines={1}>
                          {offer.variantName} • {offer.packageQuantity} {offer.packageUnit}
                        </Text>
                        <Text style={styles.offerCity}>{offer.storeCity}</Text>
                      </View>
                      <View style={styles.offerPriceBlock}>
                        <Text style={[styles.offerNormalized, isBest && styles.offerNormalizedBest]}>
                          {formatCurrency(offer.normalizedUnitPrice)}
                          <Text style={styles.offerUnit}>/{unitLabel}</Text>
                        </Text>
                        <Text style={styles.offerPackagePrice}>
                          Embalagem {formatCurrency(offer.price)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.badgesRow}>
                      <View style={[styles.pill, { backgroundColor: freshnessBadge.bg }]}>
                        <Text style={[styles.pillText, { color: freshnessBadge.fg }]}>
                          {freshnessBadge.label}
                        </Text>
                      </View>
                      <View style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
                        <Text style={[styles.pillText, { color: colors.textSecondary }]}>
                          {getSourceLabel(offer.source)}
                        </Text>
                      </View>
                      {offer.promo ? (
                        <View style={[styles.pill, { backgroundColor: colors.secondarySoft }]}>
                          <Text style={[styles.pillText, { color: colors.secondaryDark }]}>
                            Promoção
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}

              <Text style={styles.anonymousNote}>
                Preços comunitários anônimos dos últimos 45 dias.
              </Text>
            </ScrollView>
          )}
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
    maxHeight: '85%',
    minHeight: '45%',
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
  headerEyebrow: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 2,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centeredBox: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  helperText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    textAlign: 'center',
    lineHeight: 22,
  },
  errorText: {
    color: colors.error,
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
    textAlign: 'center',
  },
  body: {
    padding: spacing.md,
    gap: spacing.sm + 4,
    paddingBottom: spacing.xl,
  },
  bestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  bestBannerText: {
    gap: 2,
  },
  bestBannerLabel: {
    color: colors.primaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  bestBannerValue: {
    color: colors.primary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title + 2,
  },
  bestBannerUnit: {
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  bestBannerBadge: {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
  },
  bestBannerBadgeText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  alertToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.tertiarySoft,
  },
  alertToggleText: {
    color: colors.tertiary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  alertFormCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
    gap: spacing.xs + 2,
  },
  alertFormTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  alertFormRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  alertInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    fontFamily: fonts.bold,
    fontSize: typography.body,
    color: colors.text,
  },
  alertSaveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertSaveText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  alertFeedbackBox: {
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
  },
  alertFeedbackSuccess: {
    backgroundColor: colors.primarySoft,
  },
  alertFeedbackError: {
    backgroundColor: colors.errorBackground,
  },
  alertFeedbackText: {
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  offerCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  offerCardBest: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  offerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  offerMain: {
    flex: 1,
    gap: 2,
  },
  offerStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cheapestPill: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  cheapestPillText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  offerStore: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  offerVariant: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  offerCity: {
    color: colors.textMuted,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  offerPriceBlock: {
    alignItems: 'flex-end',
    gap: 2,
  },
  offerNormalized: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 1,
  },
  offerNormalizedBest: {
    color: colors.primary,
  },
  offerUnit: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  offerPackagePrice: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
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
  anonymousNote: {
    color: colors.textMuted,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
