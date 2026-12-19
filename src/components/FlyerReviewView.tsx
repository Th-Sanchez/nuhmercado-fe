import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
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
import { type ProductVariant, searchCatalogVariants } from '../api/catalogApi';
import type { ConfirmFlyerPayload, FlyerDetail } from '../api/flyerApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface EditableFlyerItem {
  key: string;
  rawDescription: string;
  promoPrice: string;
  productVariantId: string | null;
  productVariantName: string | null;
}

interface FlyerReviewViewProps {
  flyer: FlyerDetail;
  isConfirming: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: (payload: ConfirmFlyerPayload) => void;
}

function parsePrice(raw: string): number | null {
  const num = Number(raw.trim().replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

export function FlyerReviewView({
  flyer,
  isConfirming,
  errorMessage,
  onCancel,
  onConfirm,
}: FlyerReviewViewProps) {
  const [items, setItems] = useState<EditableFlyerItem[]>(() =>
    flyer.items.map((item) => ({
      key: item.id,
      rawDescription: item.rawDescription,
      promoPrice: item.promoPrice.toFixed(2).replace('.', ','),
      productVariantId: item.productVariantId,
      productVariantName: item.productVariantName,
    }))
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [pickingItemKey, setPickingItemKey] = useState<string | null>(null);
  const [variantQuery, setVariantQuery] = useState('');

  const variantsQuery = useQuery({
    queryKey: ['flyer-variant-search', variantQuery],
    queryFn: () => searchCatalogVariants(variantQuery, 15),
    enabled: Boolean(pickingItemKey),
  });

  const linkedCount = items.filter((item) => Boolean(item.productVariantId)).length;

  function updateItem(key: string, patch: Partial<EditableFlyerItem>) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function addEmptyOffer() {
    setItems((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}`,
        rawDescription: '',
        promoPrice: '',
        productVariantId: null,
        productVariantName: null,
      },
    ]);
  }

  function handleSelectVariant(variant: ProductVariant) {
    if (!pickingItemKey) {
      return;
    }
    updateItem(pickingItemKey, {
      productVariantId: variant.id,
      productVariantName: variant.variantName,
      rawDescription:
        items.find((i) => i.key === pickingItemKey)?.rawDescription.trim() || variant.variantName,
    });
    setPickingItemKey(null);
    setVariantQuery('');
  }

  function handleSubmit() {
    const validItems: ConfirmFlyerPayload['items'] = [];
    for (const item of items) {
      const desc = item.rawDescription.trim();
      const price = parsePrice(item.promoPrice);
      if (!desc) {
        setLocalError('Preencha a descrição de todas as ofertas ou remova as linhas vazias.');
        return;
      }
      if (price === null) {
        setLocalError(`Informe um preço promocional válido para "${desc}".`);
        return;
      }
      validItems.push({
        rawDescription: desc,
        promoPrice: price,
        productVariantId: item.productVariantId,
      });
    }

    if (!validItems.some((item) => item.productVariantId !== null)) {
      setLocalError('Vincule pelo menos uma oferta a um produto do catálogo.');
      return;
    }

    setLocalError(null);
    onConfirm({
      storeId: flyer.storeId,
      validUntil: flyer.validUntil,
      items: validItems,
    });
  }

  const combinedError = localError ?? errorMessage;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerCard}>
          <View style={styles.headerBadge}>
            <Ionicons name="pricetags-outline" size={16} color={colors.secondaryDark} />
            <Text style={styles.headerBadgeText}>Encarte de ofertas</Text>
          </View>
          <Text style={styles.title}>{flyer.storeName}</Text>
          <Text style={styles.subtitle}>
            {items.length} {items.length === 1 ? 'oferta extraída' : 'ofertas extraídas'} •{' '}
            {linkedCount} {linkedCount === 1 ? 'vinculada' : 'vinculadas'}
          </Text>
          <View style={styles.noteBox}>
            <Ionicons name="information-circle-outline" size={16} color={colors.tertiary} />
            <Text style={styles.noteText}>
              Encartes atualizam apenas as promoções comunitárias e não entram no seu histórico de gastos pessoais.
            </Text>
          </View>
        </View>

        {combinedError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>{combinedError}</Text>
          </View>
        ) : null}

        {items.map((item) => (
          <View key={item.key} style={styles.itemCard}>
            <View style={styles.itemHeader}>
              <TextInput
                style={styles.descInput}
                value={item.rawDescription}
                onChangeText={(text) => updateItem(item.key, { rawDescription: text })}
                placeholder="Nome do produto no encarte"
                placeholderTextColor={colors.textMuted}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remover oferta"
                style={styles.removeBtn}
                onPress={() => removeItem(item.key)}
              >
                <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
              </Pressable>
            </View>

            <View style={styles.itemRow}>
              <View style={styles.priceField}>
                <Text style={styles.fieldLabel}>Preço promo (R$)</Text>
                <TextInput
                  style={styles.priceInput}
                  value={item.promoPrice}
                  onChangeText={(text) => updateItem(item.key, { promoPrice: text })}
                  keyboardType="decimal-pad"
                  placeholder="0,00"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                style={[
                  styles.linkButton,
                  item.productVariantId ? styles.linkButtonLinked : styles.linkButtonPending,
                ]}
                onPress={() => {
                  setVariantQuery(item.rawDescription.split(' ').slice(0, 2).join(' '));
                  setPickingItemKey(item.key);
                }}
              >
                <Ionicons
                  name={item.productVariantId ? 'checkmark-circle' : 'link-outline'}
                  size={16}
                  color={item.productVariantId ? colors.primary : colors.secondaryDark}
                />
                <Text
                  style={[
                    styles.linkButtonText,
                    item.productVariantId
                      ? styles.linkButtonTextLinked
                      : styles.linkButtonTextPending,
                  ]}
                  numberOfLines={1}
                >
                  {item.productVariantName ?? 'Vincular produto'}
                </Text>
              </Pressable>
            </View>
          </View>
        ))}

        <Pressable accessibilityRole="button" style={styles.addRowBtn} onPress={addEmptyOffer}>
          <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.addRowBtnText}>Adicionar oferta</Text>
        </Pressable>

        <View style={styles.actionsRow}>
          <Pressable
            accessibilityRole="button"
            disabled={isConfirming}
            style={styles.cancelBtn}
            onPress={onCancel}
          >
            <Text style={styles.cancelBtnText}>Cancelar</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={isConfirming || linkedCount === 0}
            style={({ pressed }) => [
              styles.publishBtn,
              (pressed || isConfirming || linkedCount === 0) && styles.pressed,
            ]}
            onPress={handleSubmit}
          >
            {isConfirming ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.publishBtnText}>Publicar ofertas</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        visible={Boolean(pickingItemKey)}
        animationType="slide"
        transparent
        onRequestClose={() => setPickingItemKey(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Vincular produto do catálogo</Text>
              <Pressable style={styles.closeBtn} onPress={() => setPickingItemKey(null)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.modalBody}>
              <TextInput
                style={styles.modalSearch}
                value={variantQuery}
                onChangeText={setVariantQuery}
                placeholder="Buscar marca ou produto..."
                placeholderTextColor={colors.textMuted}
              />
              {variantsQuery.isLoading ? (
                <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: spacing.lg }} />
              ) : (
                <ScrollView contentContainerStyle={styles.variantList}>
                  {(variantsQuery.data ?? []).map((variant) => (
                    <Pressable
                      key={variant.id}
                      style={styles.variantRow}
                      onPress={() => handleSelectVariant(variant)}
                    >
                      <View style={styles.variantInfo}>
                        <Text style={styles.variantName}>{variant.variantName}</Text>
                        <Text style={styles.variantMeta}>
                          {variant.brand} • {variant.packageQuantity} {variant.packageUnit}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.sm + 4,
    paddingBottom: spacing.xl,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 2,
    ...shadows.card,
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 4,
  },
  headerBadgeText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 1,
  },
  subtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  noteBox: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.tertiarySoft,
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  noteText: {
    flex: 1,
    color: colors.tertiary,
    fontFamily: fonts.semiBold,
    fontSize: typography.micro,
    lineHeight: 17,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  descInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 44,
    fontFamily: fonts.bold,
    fontSize: typography.body,
    color: colors.text,
  },
  removeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  priceField: {
    width: 112,
    gap: 4,
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: typography.micro,
  },
  priceInput: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    minHeight: 44,
    fontFamily: fonts.extraBold,
    fontSize: typography.body,
    color: colors.text,
  },
  linkButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 4,
    borderWidth: 1,
  },
  linkButtonLinked: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
  },
  linkButtonPending: {
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
  },
  linkButtonText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  linkButtonTextLinked: {
    color: colors.primaryDark,
  },
  linkButtonTextPending: {
    color: colors.secondaryDark,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.primaryMuted,
    backgroundColor: colors.surface,
  },
  addRowBtnText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  cancelBtnText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  publishBtn: {
    flex: 1.6,
    minHeight: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishBtnText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '80%',
    minHeight: '50%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: spacing.md,
    gap: spacing.sm,
    flex: 1,
  },
  modalSearch: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
  },
  variantList: {
    gap: spacing.xs + 2,
    paddingBottom: spacing.xl,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  variantInfo: {
    flex: 1,
    gap: 2,
  },
  variantName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  variantMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  pressed: {
    opacity: 0.72,
  },
});
