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
import {
  type BaseUnit,
  type CanonicalProduct,
  createCatalogProduct,
  createCatalogVariant,
  type EanLookupResponse,
  searchCatalogProducts,
} from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import type { AddShoppingListItemPayload } from '../api/shoppingListApi';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

interface QuickVariantRegisterModalProps {
  visible: boolean;
  lookup: EanLookupResponse | null;
  onClose: () => void;
  onRegisteredAndAdd: (payload: AddShoppingListItemPayload) => void;
}

const BASE_UNITS: readonly { value: BaseUnit; label: string }[] = [
  { value: 'KG', label: 'Peso (kg/g)' },
  { value: 'L', label: 'Volume (L/ml)' },
  { value: 'UN', label: 'Unidade (un)' },
];

function getCompatibleUnits(baseUnit: BaseUnit): string[] {
  switch (baseUnit) {
    case 'KG':
      return ['g', 'kg'];
    case 'L':
      return ['ml', 'L'];
    case 'UN':
    default:
      return ['un'];
  }
}

function inferBaseUnit(packageUnit: string | null | undefined): BaseUnit {
  const lower = packageUnit?.toLowerCase();
  if (lower === 'g' || lower === 'kg') {
    return 'KG';
  }
  if (lower === 'ml' || lower === 'l') {
    return 'L';
  }
  return 'UN';
}

export function QuickVariantRegisterModal({
  visible,
  lookup,
  onClose,
  onRegisteredAndAdd,
}: QuickVariantRegisterModalProps) {
  const queryClient = useQueryClient();

  const [canonicalSearch, setCanonicalSearch] = useState('');
  const [selectedCanonical, setSelectedCanonical] = useState<CanonicalProduct | null>(null);
  const [createNewCanonical, setCreateNewCanonical] = useState(false);
  const [newCanonicalName, setNewCanonicalName] = useState('');
  const [newCanonicalCategory, setNewCanonicalCategory] = useState('Mercearia');
  const [newCanonicalBaseUnit, setNewCanonicalBaseUnit] = useState<BaseUnit>('UN');

  const [brand, setBrand] = useState('');
  const [variantName, setVariantName] = useState('');
  const [packageQuantity, setPackageQuantity] = useState('1');
  const [packageUnit, setPackageUnit] = useState('un');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !lookup) {
      return;
    }
    const suggestion = lookup.externalSuggestion;
    const inferredBase = inferBaseUnit(suggestion?.packageUnit);
    const compatible = getCompatibleUnits(inferredBase);

    setCanonicalSearch(suggestion?.productName ?? '');
    setSelectedCanonical(null);
    setCreateNewCanonical(false);
    setNewCanonicalName(suggestion?.productName ?? '');
    setNewCanonicalCategory(suggestion?.category ?? 'Mercearia');
    setNewCanonicalBaseUnit(inferredBase);

    setBrand(suggestion?.brand ?? '');
    setVariantName(suggestion?.productName ?? '');
    setPackageQuantity(
      suggestion?.packageQuantity ? String(suggestion.packageQuantity).replace('.', ',') : '1'
    );
    setPackageUnit(
      suggestion?.packageUnit && compatible.includes(suggestion.packageUnit)
        ? suggestion.packageUnit
        : compatible[0]
    );
    setFormError(null);
  }, [visible, lookup]);

  const productsQuery = useQuery({
    queryKey: ['quick-register-products', canonicalSearch],
    queryFn: () => searchCatalogProducts(canonicalSearch, 8),
    enabled: visible && !createNewCanonical,
  });

  const activeBaseUnit: BaseUnit = createNewCanonical
    ? newCanonicalBaseUnit
    : selectedCanonical?.baseUnit ?? newCanonicalBaseUnit;
  const compatibleUnits = getCompatibleUnits(activeBaseUnit);

  useEffect(() => {
    if (!compatibleUnits.includes(packageUnit)) {
      setPackageUnit(compatibleUnits[0]);
    }
  }, [activeBaseUnit]);

  const registerMutation = useMutation({
    mutationFn: async () => {
      if (!lookup) {
        throw new Error('Código EAN ausente.');
      }
      const trimmedBrand = brand.trim();
      const trimmedVariantName = variantName.trim();
      const parsedQty = Number(packageQuantity.trim().replace(',', '.'));

      if (trimmedBrand.length < 1) {
        throw new Error('Informe a marca do produto.');
      }
      if (trimmedVariantName.length < 2) {
        throw new Error('Informe o nome da embalagem.');
      }
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        throw new Error('Informe uma quantidade válida maior que zero.');
      }

      let canonicalProductId = selectedCanonical?.id;
      if (createNewCanonical) {
        const trimmedName = newCanonicalName.trim();
        if (trimmedName.length < 2) {
          throw new Error('Informe o nome do produto genérico.');
        }
        const createdProduct = await createCatalogProduct({
          name: trimmedName,
          category: newCanonicalCategory.trim() || 'Mercearia',
          baseUnit: newCanonicalBaseUnit,
        });
        canonicalProductId = createdProduct.id;
      }

      if (!canonicalProductId) {
        throw new Error('Selecione um produto genérico ou crie um novo.');
      }

      const createdVariant = await createCatalogVariant({
        canonicalProductId,
        brand: trimmedBrand,
        variantName: trimmedVariantName,
        packageQuantity: parsedQty,
        packageUnit,
        ean: lookup.ean,
      });

      return {
        canonicalProductId,
        desiredQuantity: parsedQty,
        desiredUnit: packageUnit,
        preferenceMode: 'SPECIFIC_VARIANT' as const,
        preferredVariantId: createdVariant.id,
      };
    },
    onSuccess: (addPayload) => {
      void queryClient.invalidateQueries({ queryKey: ['catalog-products'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog-product-detail'] });
      setFormError(null);
      onRegisteredAndAdd(addPayload);
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        setFormError(error.fieldErrors[0]?.message ?? error.message);
      } else if (error instanceof Error) {
        setFormError(error.message);
      } else {
        setFormError('Não foi possível cadastrar este produto.');
      }
    },
  });

  const products = productsQuery.data ?? [];

  return (
    <Modal visible={visible && Boolean(lookup)} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Cadastrar produto</Text>
              <Text style={styles.headerSub}>EAN {lookup?.ean}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar cadastro"
              style={styles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {lookup?.externalSuggestion ? (
              <View style={styles.prefillBanner}>
                <Ionicons name="sparkles-outline" size={18} color={colors.primary} />
                <Text style={styles.prefillBannerText}>
                  Dados pré-preenchidos pelo Open Food Facts. Confira antes de salvar.
                </Text>
              </View>
            ) : null}

            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>1. Produto genérico</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setCreateNewCanonical((prev) => !prev);
                    setSelectedCanonical(null);
                  }}
                >
                  <Text style={styles.toggleLink}>
                    {createNewCanonical ? 'Buscar existente' : 'Criar novo'}
                  </Text>
                </Pressable>
              </View>

              {createNewCanonical ? (
                <View style={styles.fieldStack}>
                  <Text style={styles.label}>Nome genérico</Text>
                  <TextInput
                    style={styles.input}
                    value={newCanonicalName}
                    onChangeText={setNewCanonicalName}
                    placeholder="Ex.: Leite Condensado"
                    placeholderTextColor={colors.textMuted}
                  />
                  <Text style={styles.label}>Categoria</Text>
                  <TextInput
                    style={styles.input}
                    value={newCanonicalCategory}
                    onChangeText={setNewCanonicalCategory}
                    placeholder="Ex.: Mercearia"
                    placeholderTextColor={colors.textMuted}
                  />
                  <Text style={styles.label}>Unidade de comparação</Text>
                  <View style={styles.chipsRow}>
                    {BASE_UNITS.map((option) => {
                      const active = newCanonicalBaseUnit === option.value;
                      return (
                        <Pressable
                          key={option.value}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setNewCanonicalBaseUnit(option.value)}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {option.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : (
                <View style={styles.fieldStack}>
                  <TextInput
                    style={styles.input}
                    value={canonicalSearch}
                    onChangeText={setCanonicalSearch}
                    placeholder="Buscar produto (ex.: Arroz, Café, Leite...)"
                    placeholderTextColor={colors.textMuted}
                  />
                  {productsQuery.isLoading ? (
                    <ActivityIndicator size="small" color={colors.primary} style={styles.loader} />
                  ) : products.length === 0 ? (
                    <Text style={styles.mutedText}>
                      Nenhum produto encontrado. Toque em "Criar novo" acima.
                    </Text>
                  ) : (
                    <View style={styles.productList}>
                      {products.map((product) => {
                        const active = selectedCanonical?.id === product.id;
                        return (
                          <Pressable
                            key={product.id}
                            style={[styles.productRow, active && styles.productRowActive]}
                            onPress={() => setSelectedCanonical(product)}
                          >
                            <View style={styles.productRowText}>
                              <Text style={[styles.productName, active && styles.chipTextActive]}>
                                {product.name}
                              </Text>
                              <Text style={styles.productCategory}>
                                {product.category} • {product.baseUnit}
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
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>2. Embalagem</Text>
              <View style={styles.fieldStack}>
                <Text style={styles.label}>Marca</Text>
                <TextInput
                  style={styles.input}
                  value={brand}
                  onChangeText={setBrand}
                  placeholder="Ex.: Nestlé, Pilão, Camil"
                  placeholderTextColor={colors.textMuted}
                />

                <Text style={styles.label}>Nome da embalagem</Text>
                <TextInput
                  style={styles.input}
                  value={variantName}
                  onChangeText={setVariantName}
                  placeholder="Ex.: Leite Condensado Moça 395g"
                  placeholderTextColor={colors.textMuted}
                />

                <View style={styles.twoCol}>
                  <View style={styles.colQty}>
                    <Text style={styles.label}>Quantidade</Text>
                    <TextInput
                      style={styles.input}
                      value={packageQuantity}
                      onChangeText={setPackageQuantity}
                      keyboardType="decimal-pad"
                      placeholder="1"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                  <View style={styles.colUnit}>
                    <Text style={styles.label}>Unidade</Text>
                    <View style={styles.chipsRow}>
                      {compatibleUnits.map((unit) => {
                        const active = packageUnit === unit;
                        return (
                          <Pressable
                            key={unit}
                            style={[styles.chip, active && styles.chipActive]}
                            onPress={() => setPackageUnit(unit)}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {unit}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            </View>

            {formError ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={registerMutation.isPending}
              style={({ pressed }) => [
                styles.saveButton,
                (pressed || registerMutation.isPending) && styles.pressed,
              ]}
              onPress={() => registerMutation.mutate()}
            >
              {registerMutation.isPending ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.saveButtonText}>Salvar e adicionar na lista</Text>
              )}
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '92%',
    minHeight: '60%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  prefillBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  prefillBannerText: {
    flex: 1,
    color: colors.primaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
    lineHeight: 19,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  toggleLink: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  fieldStack: {
    gap: 8,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  input: {
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 46,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
  },
  loader: {
    marginVertical: spacing.xs,
  },
  mutedText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  productList: {
    gap: 6,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm,
    minHeight: 46,
  },
  productRowActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  productRowText: {
    flex: 1,
    gap: 1,
  },
  productName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  productCategory: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  colQty: {
    flex: 1,
    gap: 6,
  },
  colUnit: {
    flex: 1.2,
    gap: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minHeight: 42,
    paddingHorizontal: spacing.sm + 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  chipTextActive: {
    color: colors.primaryDark,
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
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  pressed: {
    opacity: 0.85,
  },
});
