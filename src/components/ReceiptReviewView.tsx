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
import { colors, radius, spacing, typography } from '../theme/tokens';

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
  const stores = storesQuery.data ?? [];

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>1. Confirme o mercado</Text>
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
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>2. Revise os itens ({items.length})</Text>
            <Text style={styles.totalLabel}>Total: R$ {formatMoney(computedTotal)}</Text>
          </View>

          {items.map((item) => {
            const isLinked = item.productVariantId !== null;
            return (
              <View
                key={item.localId}
                style={[styles.itemBox, !isLinked && styles.itemBoxUnlinked]}
              >
                <View style={styles.rowBetween}>
                  <TextInput
                    style={[styles.input, styles.descInput]}
                    value={item.rawDescription}
                    onChangeText={(text) => updateItem(item.localId, { rawDescription: text })}
                    placeholder="Descrição do item"
                    placeholderTextColor={colors.textSecondary}
                  />
                  <Pressable accessibilityRole="button" onPress={() => removeItem(item.localId)} style={styles.iconBtn}>
                    <Ionicons name="trash-outline" size={20} color={colors.error} />
                  </Pressable>
                </View>

                <View style={styles.numberRow}>
                  <View style={styles.numberField}>
                    <Text style={styles.caption}>Qtd.</Text>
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

                <Pressable
                  accessibilityRole="button"
                  style={[styles.linkBtn, isLinked ? styles.linkBtnDone : styles.linkBtnWarn]}
                  onPress={() => {
                    setLinkerItemId(item.localId);
                    setVariantSearch(item.rawDescription);
                  }}
                >
                  <Ionicons
                    name={isLinked ? 'checkmark-circle' : 'alert-circle-outline'}
                    size={18}
                    color={isLinked ? colors.primary : '#B45309'}
                  />
                  <Text style={[styles.linkBtnText, isLinked ? styles.linkedText : styles.unlinkedText]}>
                    {isLinked
                      ? `${item.productVariantName ?? 'Produto vinculado'}${item.matchedByAlias ? ' (automático)' : ''}`
                      : 'Sem vínculo no catálogo — tocar para associar'}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.switchTextGroup}>
              <Text style={styles.sectionTitle}>Dar baixa na lista ativa</Text>
              <Text style={styles.caption}>
                Marca automaticamente como comprados os itens correspondentes.
              </Text>
            </View>
            <Switch
              value={autoCheckList}
              onValueChange={setAutoCheckList}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.surface}
            />
          </View>
        </View>

        {displayError ? (
          <View style={styles.errorBox}>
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
            <Text style={styles.primaryButtonText}>Confirmar notinha</Text>
          )}
        </Pressable>

        <Pressable accessibilityRole="button" disabled={isConfirming} style={styles.secondaryButton} onPress={onCancel}>
          <Text style={styles.secondaryButtonText}>Voltar e tirar outra foto</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={linkerItemId !== null} animationType="slide" presentationStyle="pageSheet">
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Associar ao catálogo</Text>
            <Pressable accessibilityRole="button" onPress={() => setLinkerItemId(null)}>
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <TextInput
              style={styles.input}
              value={variantSearch}
              onChangeText={setVariantSearch}
              placeholder="Buscar marca ou produto..."
              placeholderTextColor={colors.textSecondary}
              autoFocus
            />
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
                    <Text style={styles.variantName}>{variant.variantName}</Text>
                    <Text style={styles.caption}>
                      {variant.brand} • {variant.packageQuantity} {variant.packageUnit}
                    </Text>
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
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  totalLabel: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  storeRow: {
    gap: spacing.sm,
    paddingVertical: 4,
  },
  storeChip: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 42,
    justifyContent: 'center',
  },
  storeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  storeChipText: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  storeChipTextActive: {
    color: colors.surface,
  },
  itemBox: {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  itemBoxUnlinked: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    minHeight: 44,
    fontSize: typography.body,
    color: colors.text,
  },
  descInput: {
    flex: 1,
  },
  iconBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  numberField: {
    flex: 1,
    gap: 2,
  },
  caption: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  linkBtnDone: {
    backgroundColor: colors.successBackground,
  },
  linkBtnWarn: {
    backgroundColor: '#FEF3C7',
  },
  linkBtnText: {
    flex: 1,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  linkedText: {
    color: colors.primary,
  },
  unlinkedText: {
    color: '#92400E',
  },
  switchTextGroup: {
    flex: 1,
    gap: 2,
  },
  errorBox: {
    backgroundColor: colors.errorBackground,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: typography.body,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  secondaryButton: {
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: colors.textSecondary,
    fontSize: typography.body,
    fontWeight: '600',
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
  modalBody: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  variantList: {
    gap: spacing.sm,
  },
  variantRow: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: 2,
  },
  variantName: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
});
