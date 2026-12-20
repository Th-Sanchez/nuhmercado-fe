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
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiError } from '../api/httpClient';
import {
  deleteMyStoreReview,
  fetchStoreReviews,
  upsertMyStoreReview,
} from '../api/storeReviewApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface StoreReviewsModalProps {
  visible: boolean;
  storeId: string | null;
  storeName?: string;
  onClose: () => void;
}

const CRITERIA_LABELS = [
  { key: 'cleanliness', label: 'Limpeza e higiene' },
  { key: 'infrastructure', label: 'Infraestrutura e organização' },
  { key: 'productQuality', label: 'Qualidade dos produtos' },
  { key: 'serviceCheckout', label: 'Atendimento e caixa' },
] as const;

function formatRating(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  return value.toFixed(1).replace('.', ',');
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function StarRow({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.starRow}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          accessibilityRole="button"
          accessibilityLabel={`Nota ${star} de 5`}
          disabled={disabled}
          style={styles.starButton}
          onPress={() => onChange(star)}
        >
          <Ionicons
            name={star <= value ? 'star' : 'star-outline'}
            size={28}
            color={star <= value ? colors.secondary : colors.borderStrong}
          />
        </Pressable>
      ))}
    </View>
  );
}

export function StoreReviewsModal({
  visible,
  storeId,
  storeName,
  onClose,
}: StoreReviewsModalProps) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [cleanliness, setCleanliness] = useState(5);
  const [infrastructure, setInfrastructure] = useState(5);
  const [productQuality, setProductQuality] = useState(5);
  const [serviceCheckout, setServiceCheckout] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const reviewsQuery = useQuery({
    queryKey: ['store-reviews', storeId],
    queryFn: () => fetchStoreReviews(storeId as string),
    enabled: visible && Boolean(storeId),
  });

  useEffect(() => {
    if (!visible) {
      setFormOpen(false);
      setFeedback(null);
    }
  }, [visible]);

  function openForm() {
    const mine = reviewsQuery.data?.myReview;
    setCleanliness(mine?.cleanlinessRating ?? 5);
    setInfrastructure(mine?.infrastructureRating ?? 5);
    setProductQuality(mine?.productQualityRating ?? 5);
    setServiceCheckout(mine?.serviceCheckoutRating ?? 5);
    setComment(mine?.comment ?? '');
    setFeedback(null);
    setFormOpen(true);
  }

  function invalidateAll() {
    void queryClient.invalidateQueries({ queryKey: ['store-reviews', storeId] });
    void queryClient.invalidateQueries({ queryKey: ['optimize-list'] });
    void queryClient.invalidateQueries({ queryKey: ['stores'] });
  }

  const upsertMutation = useMutation({
    mutationFn: () =>
      upsertMyStoreReview(storeId as string, {
        cleanlinessRating: cleanliness,
        infrastructureRating: infrastructure,
        productQualityRating: productQuality,
        serviceCheckoutRating: serviceCheckout,
        comment: comment.trim() || undefined,
      }),
    onSuccess: () => {
      invalidateAll();
      setFormOpen(false);
      setFeedback({ type: 'success', text: 'Obrigado! Sua avaliação foi salva.' });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof ApiError ? error.message : 'Não foi possível salvar sua avaliação.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteMyStoreReview(storeId as string),
    onSuccess: () => {
      invalidateAll();
      setFormOpen(false);
      setFeedback({ type: 'success', text: 'Sua avaliação foi removida.' });
    },
    onError: (error) => {
      setFeedback({
        type: 'error',
        text: error instanceof ApiError ? error.message : 'Não foi possível remover sua avaliação.',
      });
    },
  });

  const overview = reviewsQuery.data;
  const summary = overview?.summary;
  const hasRatings = Boolean(summary && summary.ratingsCount > 0 && summary.averageRating !== null);

  return (
    <Modal
      visible={visible && Boolean(storeId)}
      animationType="slide"
      transparent
      onRequestClose={() => {
        if (formOpen) {
          setFormOpen(false);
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
              <Text style={styles.headerEyebrow}>Avaliações da comunidade</Text>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {overview?.storeName ?? storeName ?? 'Mercado'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar avaliações"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          {reviewsQuery.isLoading ? (
            <View style={styles.centeredBox}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.mutedText}>Carregando avaliações...</Text>
            </View>
          ) : reviewsQuery.isError ? (
            <View style={styles.centeredBox}>
              <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
              <Text style={styles.errorText}>Não foi possível carregar as avaliações.</Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.summaryCard}>
                <View style={styles.summaryTopRow}>
                  <View style={styles.bigScoreBox}>
                    <Ionicons name="star" size={26} color={colors.secondary} />
                    <Text style={styles.bigScoreText}>
                      {hasRatings ? formatRating(summary?.averageRating) : 'Novo'}
                    </Text>
                  </View>
                  <Text style={styles.ratingsCountText}>
                    {hasRatings
                      ? `${summary!.ratingsCount} ${
                          summary!.ratingsCount === 1 ? 'avaliação' : 'avaliações'
                        }`
                      : 'Sem avaliações ainda'}
                  </Text>
                </View>

                {hasRatings ? (
                  <View style={styles.criteriaBars}>
                    {[
                      { label: 'Limpeza e higiene', value: summary?.averageCleanliness },
                      { label: 'Infraestrutura', value: summary?.averageInfrastructure },
                      { label: 'Qualidade dos produtos', value: summary?.averageProductQuality },
                      { label: 'Atendimento e caixa', value: summary?.averageServiceCheckout },
                    ].map((row) => {
                      const pct =
                        typeof row.value === 'number'
                          ? Math.min(Math.max((row.value / 5) * 100, 0), 100)
                          : 0;
                      return (
                        <View key={row.label} style={styles.barRow}>
                          <Text style={styles.barLabel}>{row.label}</Text>
                          <View style={styles.barTrack}>
                            <View style={[styles.barFill, { width: `${pct}%` }]} />
                          </View>
                          <Text style={styles.barValue}>{formatRating(row.value)}</Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              {feedback ? (
                <View
                  style={[
                    styles.feedbackBox,
                    feedback.type === 'success' ? styles.feedbackSuccess : styles.feedbackError,
                  ]}
                >
                  <Text
                    style={[
                      styles.feedbackText,
                      feedback.type === 'success'
                        ? { color: colors.primaryDark }
                        : { color: colors.error },
                    ]}
                  >
                    {feedback.text}
                  </Text>
                </View>
              ) : null}

              {!formOpen ? (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  onPress={openForm}
                >
                  <Ionicons name="star-outline" size={18} color={colors.surface} />
                  <Text style={styles.primaryButtonText}>
                    {overview?.myReview ? 'Editar minha avaliação' : 'Avaliar este mercado'}
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.formCard}>
                  <Text style={styles.formTitle}>
                    {overview?.myReview ? 'Atualize sua avaliação' : 'Como foi comprar aqui?'}
                  </Text>

                  {CRITERIA_LABELS.map((item) => {
                    const value =
                      item.key === 'cleanliness'
                        ? cleanliness
                        : item.key === 'infrastructure'
                          ? infrastructure
                          : item.key === 'productQuality'
                            ? productQuality
                            : serviceCheckout;
                    const setter =
                      item.key === 'cleanliness'
                        ? setCleanliness
                        : item.key === 'infrastructure'
                          ? setInfrastructure
                          : item.key === 'productQuality'
                            ? setProductQuality
                            : setServiceCheckout;

                    return (
                      <View key={item.key} style={styles.criterionBlock}>
                        <Text style={styles.criterionLabel}>{item.label}</Text>
                        <StarRow
                          value={value}
                          onChange={setter}
                          disabled={upsertMutation.isPending}
                        />
                      </View>
                    );
                  })}

                  <View style={styles.criterionBlock}>
                    <Text style={styles.criterionLabel}>Comentário opcional</Text>
                    <TextInput
                      style={styles.commentInput}
                      value={comment}
                      onChangeText={setComment}
                      placeholder="Ex.: Hortifruti ótimo às quartas, estacionamento fácil..."
                      placeholderTextColor={colors.textMuted}
                      multiline
                      maxLength={500}
                      editable={!upsertMutation.isPending}
                    />
                  </View>

                  <View style={styles.formActions}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={upsertMutation.isPending}
                      style={styles.cancelButton}
                      onPress={() => setFormOpen(false)}
                    >
                      <Text style={styles.cancelButtonText}>Cancelar</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={upsertMutation.isPending}
                      style={[styles.saveButton, upsertMutation.isPending && styles.pressed]}
                      onPress={() => upsertMutation.mutate()}
                    >
                      {upsertMutation.isPending ? (
                        <ActivityIndicator color={colors.surface} />
                      ) : (
                        <Text style={styles.saveButtonText}>Salvar avaliação</Text>
                      )}
                    </Pressable>
                  </View>

                  {overview?.myReview ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={deleteMutation.isPending}
                      style={styles.deleteButton}
                      onPress={() => deleteMutation.mutate()}
                    >
                      <Text style={styles.deleteButtonText}>Remover minha avaliação</Text>
                    </Pressable>
                  ) : null}
                </View>
              )}

              <View style={styles.reviewsSection}>
                <Text style={styles.sectionTitle}>
                  Comentários ({overview?.reviews.length ?? 0})
                </Text>
                {(overview?.reviews ?? []).length === 0 ? (
                  <Text style={styles.mutedText}>
                    Seja a primeira pessoa a avaliar este mercado em São Caetano do Sul.
                  </Text>
                ) : (
                  overview!.reviews.map((review) => (
                    <View key={review.id} style={styles.reviewCard}>
                      <View style={styles.reviewHeader}>
                        <View style={styles.reviewAuthorRow}>
                          <Text style={styles.reviewAuthor}>{review.authorDisplayName}</Text>
                          {review.mine ? (
                            <View style={styles.mineBadge}>
                              <Text style={styles.mineBadgeText}>Você</Text>
                            </View>
                          ) : null}
                        </View>
                        <View style={styles.reviewScorePill}>
                          <Ionicons name="star" size={12} color={colors.secondaryDark} />
                          <Text style={styles.reviewScoreText}>
                            {formatRating(review.overallRating)}
                          </Text>
                        </View>
                      </View>
                      {review.comment ? (
                        <Text style={styles.reviewComment}>{review.comment}</Text>
                      ) : null}
                      <Text style={styles.reviewDate}>{formatDate(review.updatedAt)}</Text>
                    </View>
                  ))
                )}
              </View>
            </ScrollView>
          )}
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
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  headerTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle + 1,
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
    gap: spacing.sm,
  },
  body: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bigScoreBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bigScoreText: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.heading,
  },
  ratingsCountText: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  criteriaBars: {
    gap: 8,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  barLabel: {
    width: 140,
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.secondary,
  },
  barValue: {
    width: 28,
    textAlign: 'right',
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  feedbackBox: {
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  feedbackSuccess: {
    backgroundColor: colors.primarySoft,
  },
  feedbackError: {
    backgroundColor: colors.errorBackground,
  },
  feedbackText: {
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 50,
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  formTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  criterionBlock: {
    gap: 4,
  },
  criterionLabel: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  starRow: {
    flexDirection: 'row',
    gap: 4,
  },
  starButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentInput: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    minHeight: 76,
    textAlignVertical: 'top',
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
  },
  formActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cancelButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  saveButton: {
    flex: 1.5,
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  deleteButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: colors.error,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  reviewsSection: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle - 1,
  },
  reviewCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  reviewAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewAuthor: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  mineBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  mineBadgeText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: 10,
  },
  reviewScorePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  reviewScoreText: {
    color: colors.secondaryDark,
    fontFamily: fonts.extraBold,
    fontSize: typography.micro,
  },
  reviewComment: {
    color: colors.text,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 21,
  },
  reviewDate: {
    color: colors.textMuted,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  mutedText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
  },
  errorText: {
    color: colors.error,
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
  },
  pressed: {
    opacity: 0.85,
  },
});
