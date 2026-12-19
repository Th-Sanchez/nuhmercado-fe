import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from '@tanstack/react-query';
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
import {
  type BaseUnit,
  type CanonicalProduct,
  createCatalogProduct,
  getCatalogProductDetail,
  searchCatalogProducts,
} from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import {
  type AddShoppingListItemPayload,
  type PreferenceMode,
} from '../api/shoppingListApi';
import { colors, radius, spacing, typography } from '../theme/tokens';

interface Props {
  visible: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: AddShoppingListItemPayload) => void;
}

const UNIT_OPTIONS: Record<BaseUnit, string[]> = {
  KG: ['kg', 'g'],
  L: ['L', 'ml'],
  UN: ['un'],
};

function parseQuantity(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value * 1000) / 1000;
}

export function AddListItemModal({ visible, isSubmitting, onClose, onSubmit }: Props) {
  const [searchText, setSearchText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<CanonicalProduct | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('un');
  const [preferenceMode, setPreferenceMode] = useState<PreferenceMode>('CHEAPEST');
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [customBrand, setCustomBrand] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [newProductCategory, setNewProductCategory] = useState('Mercearia');
  const [newProductBaseUnit, setNewProductBaseUnit] = useState<BaseUnit>('UN');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchText.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (!visible) {
      setSearchText('');
      setDebouncedQuery('');
      setSelectedProduct(null);
      setQuantity('1');
      setUnit('un');
      setPreferenceMode('CHEAPEST');
      setSelectedBrands([]);
      setCustomBrand('');
      setSelectedVariantId(null);
      setCreatingProduct(false);
      setErrorMessage(null);
    }
  }, [visible]);

  const productsQuery = useQuery({
    queryKey: ['catalog-search', debouncedQuery],
    queryFn: () => searchCatalogProducts(debouncedQuery, 20),
    enabled: visible && !selectedProduct,
  });

  const detailQuery = useQuery({
    queryKey: ['catalog-product-detail', selectedProduct?.id],
    queryFn: () => getCatalogProductDetail(selectedProduct!.id),
    enabled: visible && selectedProduct !== null,
  });

  const createProductMutation = useMutation({
    mutationFn: createCatalogProduct,
    onSuccess: (created) => {
      handleSelectProduct(created);
      setCreatingProduct(false);
      setErrorMessage(null);
    },
    onError: (error) => {
      setErrorMessage(error instanceof ApiError ? error.message : 'Não foi possível criar o produto.');
    },
  });

  function handleSelectProduct(product: CanonicalProduct) {
    setSelectedProduct(product);
    setUnit(UNIT_OPTIONS[product.baseUnit][0]);
    setQuantity('1');
    setPreferenceMode('CHEAPEST');
    setSelectedBrands([]);
    setSelectedVariantId(null);
    setErrorMessage(null);
  }

  function toggleBrand(brand: string) {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((item) => item !== brand) : [...prev, brand]
    );
  }

  function handleAddCustomBrand() {
    const trimmed = customBrand.trim();
    if (!trimmed) {
      return;
    }
    if (!selectedBrands.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedBrands((prev) => [...prev, trimmed]);
    }
    setCustomBrand('');
  }

  function handleConfirm() {
    if (!selectedProduct) {
      setErrorMessage('Selecione um produto primeiro.');
      return;
    }
    const parsedQty = parseQuantity(quantity);
    if (parsedQty === null) {
      setErrorMessage('Informe uma quantidade válida maior que zero.');
      return;
    }
    if (preferenceMode === 'SPECIFIC_BRANDS' && selectedBrands.length === 0) {
      setErrorMessage('Selecione ou digite pelo menos uma marca aceita.');
      return;
    }
    if (preferenceMode === 'SPECIFIC_VARIANT' && !selectedVariantId) {
      setErrorMessage('Escolha o produto exato desejado.');
      return;
    }

    setErrorMessage(null);
    onSubmit({
      canonicalProductId: selectedProduct.id,
      desiredQuantity: parsedQty,
      desiredUnit: unit,
      preferenceMode,
      preferredBrands: preferenceMode === 'SPECIFIC_BRANDS' ? selectedBrands : undefined,
      preferredVariantId: preferenceMode === 'SPECIFIC_VARIANT' ? selectedVariantId ?? undefined : undefined,
    });
  }

  const availableBrands = detailQuery.data?.availableBrands ?? [];
  const variants = detailQuery.data?.variants ?? [];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Adicionar item</Text>
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {!selectedProduct ? (
            <View style={styles.section}>
              <Text style={styles.label}>Qual produto você quer comprar?</Text>
              <TextInput
                style={styles.input}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Ex.: arroz, leite integral, café..."
                placeholderTextColor={colors.textSecondary}
                autoFocus
              />

              {productsQuery.isLoading ? (
                <ActivityIndicator color={colors.primary} style={styles.loader} />
              ) : (
                <View style={styles.resultsList}>
                  {(productsQuery.data ?? []).map((product) => (
                    <Pressable
                      key={product.id}
                      accessibilityRole="button"
                      style={styles.resultRow}
                      onPress={() => handleSelectProduct(product)}
                    >
                      <View style={styles.resultTextGroup}>
                        <Text style={styles.resultName}>{product.name}</Text>
                        <Text style={styles.resultMeta}>
                          {product.category} • base {product.baseUnit}
                        </Text>
                      </View>
                      <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
                    </Pressable>
                  ))}
                </View>
              )}

              {!creatingProduct && searchText.trim().length >= 2 ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.outlineButton}
                  onPress={() => setCreatingProduct(true)}
                >
                  <Text style={styles.outlineButtonText}>
                    + Criar produto "{searchText.trim()}"
                  </Text>
                </Pressable>
              ) : null}

              {creatingProduct ? (
                <View style={styles.createCard}>
                  <Text style={styles.subTitle}>Novo produto: {searchText.trim()}</Text>
                  <Text style={styles.label}>Categoria</Text>
                  <TextInput
                    style={styles.input}
                    value={newProductCategory}
                    onChangeText={setNewProductCategory}
                    placeholder="Mercearia"
                    placeholderTextColor={colors.textSecondary}
                  />
                  <Text style={styles.label}>Unidade base</Text>
                  <View style={styles.chipsRow}>
                    {(['KG', 'L', 'UN'] as BaseUnit[]).map((baseUnit) => (
                      <Pressable
                        key={baseUnit}
                        accessibilityRole="button"
                        style={[styles.chip, newProductBaseUnit === baseUnit && styles.chipActive]}
                        onPress={() => setNewProductBaseUnit(baseUnit)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            newProductBaseUnit === baseUnit && styles.chipTextActive,
                          ]}
                        >
                          {baseUnit}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={createProductMutation.isPending}
                    style={styles.primaryButton}
                    onPress={() =>
                      createProductMutation.mutate({
                        name: searchText.trim(),
                        category: newProductCategory.trim() || 'Outros',
                        baseUnit: newProductBaseUnit,
                      })
                    }
                  >
                    {createProductMutation.isPending ? (
                      <ActivityIndicator color={colors.surface} />
                    ) : (
                      <Text style={styles.primaryButtonText}>Criar e selecionar</Text>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.section}>
              <View style={styles.selectedCard}>
                <View style={styles.resultTextGroup}>
                  <Text style={styles.resultName}>{selectedProduct.name}</Text>
                  <Text style={styles.resultMeta}>
                    {selectedProduct.category} • base {selectedProduct.baseUnit}
                  </Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setSelectedProduct(null)}>
                  <Text style={styles.changeText}>Trocar</Text>
                </Pressable>
              </View>

              <Text style={styles.label}>Quantidade e unidade</Text>
              <View style={styles.qtyRow}>
                <TextInput
                  style={[styles.input, styles.qtyInput]}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="decimal-pad"
                  placeholder="1"
                  placeholderTextColor={colors.textSecondary}
                />
                <View style={styles.chipsRow}>
                  {UNIT_OPTIONS[selectedProduct.baseUnit].map((opt) => (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      style={[styles.chip, unit === opt && styles.chipActive]}
                      onPress={() => setUnit(opt)}
                    >
                      <Text style={[styles.chipText, unit === opt && styles.chipTextActive]}>
                        {opt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <Text style={styles.label}>Preferência de marca</Text>
              <View style={styles.modeStack}>
                <Pressable
                  accessibilityRole="button"
                  style={[styles.modeOption, preferenceMode === 'CHEAPEST' && styles.modeOptionActive]}
                  onPress={() => setPreferenceMode('CHEAPEST')}
                >
                  <Text
                    style={[
                      styles.modeOptionTitle,
                      preferenceMode === 'CHEAPEST' && styles.modeOptionTitleActive,
                    ]}
                  >
                    Qualquer marca (mais barato)
                  </Text>
                  <Text style={styles.modeOptionHint}>Busca o menor preço por {selectedProduct.baseUnit}</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  style={[
                    styles.modeOption,
                    preferenceMode === 'SPECIFIC_BRANDS' && styles.modeOptionActive,
                  ]}
                  onPress={() => setPreferenceMode('SPECIFIC_BRANDS')}
                >
                  <Text
                    style={[
                      styles.modeOptionTitle,
                      preferenceMode === 'SPECIFIC_BRANDS' && styles.modeOptionTitleActive,
                    ]}
                  >
                    Escolher marca(s)
                  </Text>
                  <Text style={styles.modeOptionHint}>Aceita apenas as marcas que você marcar</Text>
                </Pressable>

                {variants.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    style={[
                      styles.modeOption,
                      preferenceMode === 'SPECIFIC_VARIANT' && styles.modeOptionActive,
                    ]}
                    onPress={() => setPreferenceMode('SPECIFIC_VARIANT')}
                  >
                    <Text
                      style={[
                        styles.modeOptionTitle,
                        preferenceMode === 'SPECIFIC_VARIANT' && styles.modeOptionTitleActive,
                      ]}
                    >
                      Produto exato
                    </Text>
                    <Text style={styles.modeOptionHint}>Marca e embalagem específicas</Text>
                  </Pressable>
                ) : null}
              </View>

              {preferenceMode === 'SPECIFIC_BRANDS' ? (
                <View style={styles.subSection}>
                  {availableBrands.length > 0 ? (
                    <View style={styles.chipsRow}>
                      {availableBrands.map((brand) => {
                        const active = selectedBrands.includes(brand);
                        return (
                          <Pressable
                            key={brand}
                            accessibilityRole="button"
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => toggleBrand(brand)}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {brand}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}

                  <View style={styles.qtyRow}>
                    <TextInput
                      style={[styles.input, styles.flex]}
                      value={customBrand}
                      onChangeText={setCustomBrand}
                      placeholder="Adicionar outra marca"
                      placeholderTextColor={colors.textSecondary}
                      onSubmitEditing={handleAddCustomBrand}
                    />
                    <Pressable accessibilityRole="button" style={styles.chip} onPress={handleAddCustomBrand}>
                      <Text style={styles.chipText}>+ Add</Text>
                    </Pressable>
                  </View>

                  {selectedBrands.length > 0 ? (
                    <Text style={styles.resultMeta}>
                      Marcas selecionadas: {selectedBrands.join(', ')}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {preferenceMode === 'SPECIFIC_VARIANT' ? (
                <View style={styles.subSection}>
                  {variants.map((variant) => {
                    const active = selectedVariantId === variant.id;
                    return (
                      <Pressable
                        key={variant.id}
                        accessibilityRole="button"
                        style={[styles.resultRow, active && styles.resultRowActive]}
                        onPress={() => setSelectedVariantId(variant.id)}
                      >
                        <View style={styles.resultTextGroup}>
                          <Text style={styles.resultName}>{variant.variantName}</Text>
                          <Text style={styles.resultMeta}>
                            {variant.brand} • {variant.packageQuantity} {variant.packageUnit}
                          </Text>
                        </View>
                        <Ionicons
                          name={active ? 'checkmark-circle' : 'ellipse-outline'}
                          size={24}
                          color={active ? colors.primary : colors.textSecondary}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {errorMessage ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={isSubmitting}
                style={styles.primaryButton}
                onPress={handleConfirm}
              >
                {isSubmitting ? (
                  <ActivityIndicator color={colors.surface} />
                ) : (
                  <Text style={styles.primaryButtonText}>Adicionar à lista</Text>
                )}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  headerTitle: {
    color: colors.text,
    fontSize: typography.title,
    fontWeight: '700',
  },
  closeButton: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  subSection: {
    gap: spacing.sm,
  },
  label: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  subTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    fontSize: typography.body,
    color: colors.text,
  },
  loader: {
    marginVertical: spacing.md,
  },
  resultsList: {
    gap: spacing.sm,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    minHeight: 56,
  },
  resultRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.successBackground,
  },
  resultTextGroup: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '600',
  },
  resultMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.successBackground,
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  changeText: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  qtyInput: {
    width: 100,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  chipTextActive: {
    color: colors.surface,
  },
  modeStack: {
    gap: spacing.sm,
  },
  modeOption: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: 2,
  },
  modeOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.successBackground,
  },
  modeOptionTitle: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  modeOptionTitleActive: {
    color: colors.primary,
  },
  modeOptionHint: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  createCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  outlineButton: {
    borderColor: colors.primary,
    borderWidth: 1,
    borderRadius: radius.sm,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  outlineButtonText: {
    color: colors.primary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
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
});
