import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { type ProductVariant, searchCatalogVariants } from '../api/catalogApi';
import type { ConfirmReceiptPayload, ReceiptDetail } from '../api/receiptApi';
import { fetchStores } from '../api/storeApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface EditableItem {
  localId: string;
  rawCode: string | null;
  rawDescription: string;
  quantity: string;
  unit: string | null;
  unitPrice: number;
  discount: number;
  totalPrice: string;
  productVariantId: string | null;
  productVariantName: string | null;
  matchedByAlias: boolean;
}

interface Props {
  receipt: ReceiptDetail;
  isConfirming: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onConfirm: (payload: ConfirmReceiptPayload) => void;
}

function formatMoney(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

function formatDate(iso: string | null): string {
  if (!iso) {
    return new Date().toLocaleDateString('pt-BR');
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toLocaleDateString('pt-BR');
  }
  return parsed.toLocaleDateString('pt-BR');
}

function parseMoney(raw: string): number {
  const parsed = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : 0;
}

function parseQuantity(raw: string): number {
  const parsed = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 1000) / 1000 : 1;
}

export function ReceiptReviewView({ receipt, isConfirming, errorMessage, onCancel, onConfirm }: Props) {
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(receipt.storeId);
  const [autoCheckList, setAutoCheckList] = useState(true);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [items, setItems] = useState<EditableItem[]>(() =>
    receipt.items.map((item) => ({
      localId: item.id,
      rawCode: item.rawCode,
      rawDescription: item.rawDescription,
      quantity: String(item.quantity).replace('.', ','),
      unit: item.unit,
      unitPrice: item.unitPrice,
      discount: item.discount,
      totalPrice: formatMoney(item.totalPrice),
      productVariantId: item.productVariantId,
      productVariantName: item.productVariantName,
      matchedByAlias: item.matchedByAlias,
    }))
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const [linkerItemId, setLinkerItemId] = useState<string | null>(null);
  const [variantSearch, setVariantSearch] = useState('');
  const [debouncedVariantSearch, setDebouncedVariantSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedVariantSearch(variantSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [variantSearch]);

  const storesQuery = useQuery({
    queryKey: ['stores'],
    queryFn: () => fetchStores(),
  });

  const variantsQuery = useQuery({
    queryKey: ['catalog-variants-search', debouncedVariantSearch],
    queryFn: () => searchCatalogVariants(debouncedVariantSearch, 20),
    enabled: linkerItemId !== null,
  });

  function updateItem(localId: string, patch: Partial<EditableItem>) {
    setItems((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  }

  function removeItem(localId: string) {
    setItems((prev) => prev.filter((item) => item.localId !== localId));
    if (expandedItemId === localId) {
      setExpandedItemId(null);
    }
  }

  function handleLinkVariant(variant: ProductVariant) {
    if (!linkerItemId) {
      return;
    }
    updateItem(linkerItemId, {
      productVariantId: variant.id,
      productVariantName: variant.variantName,
      matchedByAlias: false,
    });
    setLinkerItemId(null);
    setVariantSearch('');
  }

  const computedTotal = items.reduce((sum, item) => sum + parseMoney(item.totalPrice), 0);
  const autoMatchedCount = items.filter((item) => item.matchedByAlias && item.productVariantId).length;
  const stores = storesQuery.data ?? [];
  const selectedStore = stores.find((s) => s.id === selectedStoreId);
  const sourceLabel = receipt.sourceType === 'QR_AND_PHOTO' ? 'QR Code lido' : 'Foto da notinha';

  function handleConfirm() {
    if (!selectedStoreId) {
      setLocalError('Selecione o mercado da compra antes de confirmar.');
      return;
    }
    if (items.length === 0) {
      setLocalError('Mantenha pelo menos um item na notinha para confirmar.');
      return;
    }
    setLocalError(null);

    onConfirm({
      storeId: selectedStoreId,
      purchasedAt: receipt.purchasedAt,
      totalAmount: Math.round(computedTotal * 100) / 100,
      autoCheckList,
      items: items.map((item) => {
        const qty = parseQuantity(item.quantity);
        const total = parseMoney(item.totalPrice);
        const unitPrice = qty > 0 ? Math.round((total / qty) * 10000) / 10000 : total;
        return {
          rawCode: item.rawCode,
          rawDescription: item.rawDescription.trim() || 'Item sem descrição',
          quantity: qty,
          unit: item.unit,
          unitPrice,
          discount: item.discount,
          totalPrice: total,
          productVariantId: item.productVariantId,
        };
      }),
    });
  }

  const displayError = localError ?? errorMessage;

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={styles.storeIconSquare}>
              <Ionicons name="storefront-outline" size={24} color={colors.primary} />
            </View>
            <View style={styles.summaryTextGroup}>
              <View style={styles.storeNameRow}>
                <Text style={styles.storeTitle} numberOfLines={1}>
                  {selectedStore?.name ?? receipt.storeName ?? 'Selecione o mercado'}
                </Text>
                <View style={styles.itemsCountPill}>
                  <Text style={styles.itemsCountText}>
                    {items.length} {items.length === 1 ? 'item' : 'itens'}
                  </Text>
                </View>
              </View>
              <Text style={styles.summaryMeta} numberOfLines={1}>
                {formatDate(receipt.purchasedAt)} • {sourceLabel}
              </Text>
            </View>
          </View>

          {storesQuery.isLoading ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storeRow}>
              {stores.map((store) => {
                const active = selectedStoreId === store.id;
                return (
                  <Pressable
                    key={store.id}
                    accessibilityRole="button"
                    style={[styles.storeChip, active && styles.storeChipActive]}
                    onPress={() => setSelectedStoreId(store.id)}
                  >
                    <Text style={[styles.storeChipText, active && styles.storeChipTextActive]}>
                      {store.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <View style={styles.summaryDivider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalCaption}>TOTAL DA NOTINHA</Text>
            <Text style={styles.totalValue}>R$ {formatMoney(computedTotal)}</Text>
          </View>
        </View>

        {autoMatchedCount > 0 ? (
          <View style={styles.autoBanner}>
            <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
            <Text style={styles.autoBannerText}>
              {autoMatchedCount} {autoMatchedCount === 1 ? 'item reconhecido' : 'itens reconhecidos'} automaticamente pelo histórico do mercado
            </Text>
          </View>
        ) : null}

        <View style={styles.itemsList}>
          {items.map((item) => {
            const isLinked = item.productVariantId !== null;
            const isExpanded = expandedItemId === item.localId;
            const totalNum = parseMoney(item.totalPrice);
            const qtyNum = parseQuantity(item.quantity);
            const displayUnit = item.unit ? item.unit.toLowerCase() : 'un';

            return (
              <View
                key={item.localId}
                style={[styles.itemCard, !isLinked && styles.itemCardPending]}
              >
                <View style={styles.itemHeaderRow}>
                  <Text style={styles.rawDescription} numberOfLines={1}>
                    {item.rawDescription.toUpperCase()}
                  </Text>
                  {isLinked ? (
                    <View style={styles.linkedPill}>
                      <Ionicons name="checkmark-circle" size={14} color={colors.primary} />
                      <Text style={styles.linkedPillText}>Vinculado</Text>
                    </View>
                  ) : (
                    <View style={styles.pendingPill}>
                      <Ionicons name="help-circle-outline" size={14} color={colors.secondaryDark} />
                      <Text style={styles.pendingPillText}>Confirmar produto</Text>
                    </View>
                  )}
                </View>

                <View style={styles.itemMainRow}>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemTitle} numberOfLines={2}>
                      {item.productVariantName ?? item.rawDescription}
                    </Text>
                    <View style={styles.itemMetaRow}>
                      <Text style={styles.itemMeta}>
                        {qtyNum} {displayUnit} × R$ {formatMoney(item.unitPrice)}
                      </Text>
                      {item.discount > 0 ? (
                        <View style={styles.discountPill}>
                          <Text style={styles.discountPillText}>
                            -R$ {formatMoney(item.discount)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {!isLinked ? (
                      <Text style={styles.hintText}>Toque em Vincular para associar ao catálogo</Text>
                    ) : null}
                  </View>

                  <View style={styles.itemRight}>
                    <Text style={styles.itemTotal}>R$ {formatMoney(totalNum)}</Text>
                    {isLinked ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Editar item"
                        style={styles.iconBtn}
                        onPress={() => setExpandedItemId(isExpanded ? null : item.localId)}
                      >
                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'pencil-outline'}
                          size={19}
                          color={colors.textSecondary}
                        />
                      </Pressable>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.linkActionPill}
                        onPress={() => {
                          setLinkerItemId(item.localId);
                          setVariantSearch(item.rawDescription);
                        }}
                      >
                        <Text style={styles.linkActionText}>Vincular</Text>
                      </Pressable>
                    )}
                  </View>
                </View>

                {isExpanded ? (
                  <View style={styles.editPanel}>
                    <TextInput
                      style={styles.input}
                      value={item.rawDescription}
                      onChangeText={(text) => updateItem(item.localId, { rawDescription: text })}
                      placeholder="Descrição do item"
                      placeholderTextColor={colors.textMuted}
                    />
                    <View style={styles.numberRow}>
                      <View style={styles.numberField}>
                        <Text style={styles.caption}>Quantidade</Text>
                        <TextInput
                          style={styles.input}
                          value={item.quantity}
                          onChangeText={(text) => updateItem(item.localId, { quantity: text })}
                          keyboardType="decimal-pad"
                        />
                      </View>
                      <View style={styles.numberField}>
                        <Text style={styles.caption}>Total (R$)</Text>
                        <TextInput
                          style={styles.input}
                          value={item.totalPrice}
                          onChangeText={(text) => updateItem(item.localId, { totalPrice: text })}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                    <View style={styles.editActions}>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.smallOutlineBtn}
                        onPress={() => {
                          setLinkerItemId(item.localId);
                          setVariantSearch(item.rawDescription);
                        }}
                      >
                        <Ionicons name="swap-horizontal-outline" size={16} color={colors.primary} />
                        <Text style={styles.smallOutlineText}>Trocar produto</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        style={styles.smallDeleteBtn}
                        onPress={() => removeItem(item.localId)}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.error} />
                        <Text style={styles.smallDeleteText}>Remover</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <View style={styles.switchCard}>
          <View style={styles.switchTextGroup}>
            <Text style={styles.switchTitle}>Dar baixa automática na lista ativa</Text>
            <Text style={styles.caption}>
              Marca automaticamente como comprados os itens correspondentes.
            </Text>
          </View>
          <Switch
            value={autoCheckList}
            onValueChange={setAutoCheckList}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor={colors.surface}
          />
        </View>

        {displayError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>{displayError}</Text>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={isConfirming}
          style={styles.primaryButton}
          onPress={handleConfirm}
        >
          {isConfirming ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <>
              <Ionicons name="save-outline" size={20} color={colors.surface} />
              <Text style={styles.primaryButtonText}>Confirmar e salvar preços</Text>
            </>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={isConfirming}
          style={styles.secondaryButton}
          onPress={onCancel}
        >
          <Text style={styles.secondaryButtonText}>Voltar e tirar outra foto</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={linkerItemId !== null} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Associar ao catálogo</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setLinkerItemId(null)}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <View style={styles.modalSearchShell}>
              <Ionicons name="search-outline" size={19} color={colors.textSecondary} />
              <TextInput
                style={styles.modalSearchInput}
                value={variantSearch}
                onChangeText={setVariantSearch}
                placeholder="Buscar marca ou produto..."
                placeholderTextColor={colors.textMuted}
                autoFocus
              />
            </View>
            {variantsQuery.isLoading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <ScrollView contentContainerStyle={styles.variantList}>
                {(variantsQuery.data ?? []).map((variant) => (
                  <Pressable
                    key={variant.id}
                    accessibilityRole="button"
                    style={styles.variantRow}
                    onPress={() => handleLinkVariant(variant)}
                  >
                    <View style={styles.summaryTextGroup}>
                      <Text style={styles.variantName}>{variant.variantName}</Text>
                      <Text style={styles.caption}>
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
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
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
    gap: spacing.sm + 4,
    ...shadows.card,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
  },
  storeIconSquare: {
    width: 48,
    height: 48,
    borderRadius: radius.sm + 2,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTextGroup: {
    flex: 1,
    gap: 2,
  },
  storeNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  storeTitle: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  itemsCountPill: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  itemsCountText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  summaryMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  storeRow: {
    gap: spacing.sm,
  },
  storeChip: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 38,
    justifyContent: 'center',
  },
  storeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  storeChipText: {
    color: colors.text,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  storeChipTextActive: {
    color: colors.surface,
    fontFamily: fonts.bold,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalCaption: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    letterSpacing: 0.6,
  },
  totalValue: {
    color: colors.primary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title + 2,
  },
  autoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  autoBannerText: {
    flex: 1,
    color: colors.primaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
    lineHeight: 19,
  },
  itemsList: {
    gap: spacing.sm + 2,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs + 4,
    ...shadows.card,
  },
  itemCardPending: {
    borderColor: colors.secondaryBorder,
    borderWidth: 1.5,
    backgroundColor: '#FFFCFA',
  },
  itemHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rawDescription: {
    flex: 1,
    color: colors.textMuted,
    fontFamily: fonts.bold,
    fontSize: 11.5,
    letterSpacing: 0.3,
  },
  linkedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  linkedPillText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  pendingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  pendingPillText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  itemMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  itemInfo: {
    flex: 1,
    gap: 4,
  },
  itemTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  itemMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  itemMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  discountPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  discountPillText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: 11.5,
  },
  hintText: {
    color: colors.secondaryDark,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  itemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  itemTotal: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkActionPill: {
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 7,
  },
  linkActionText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  editPanel: {
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: spacing.sm,
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 44,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
  },
  numberRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  numberField: {
    flex: 1,
    gap: 4,
  },
  editActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  smallOutlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    minHeight: 40,
  },
  smallOutlineText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  smallDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.errorBackground,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
  smallDeleteText: {
    color: colors.error,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  switchTextGroup: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  caption: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
    lineHeight: 18,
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
  primaryButton: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  secondaryButton: {
    borderColor: colors.borderStrong,
    borderWidth: 1.5,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    padding: spacing.md,
  },
  modalTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.title,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  modalSearchShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  modalSearchInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typography.bodyLarge,
    color: colors.text,
    paddingVertical: 10,
  },
  variantList: {
    gap: spacing.sm,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  variantName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
});
