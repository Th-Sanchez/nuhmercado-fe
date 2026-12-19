import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { EanLookupResponse } from '../api/catalogApi';
import { ApiError } from '../api/httpClient';
import { fetchReplenishmentSuggestions } from '../api/insightsApi';
import {
  addShoppingListItem,
  type AddShoppingListItemPayload,
  deleteShoppingListItem,
  fetchShoppingListDetail,
  type ShoppingListDetail,
  type ShoppingListItem,
  type ShoppingListItemStatus,
  updateShoppingListItem,
} from '../api/shoppingListApi';
import { AddListItemModal } from '../components/AddListItemModal';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { QuickVariantRegisterModal } from '../components/QuickVariantRegisterModal';
import type { ListsStackParamList } from '../navigation/types';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

type Props = NativeStackScreenProps<ListsStackParamList, 'ListDetail'>;

function getPreferenceBadge(item: ShoppingListItem): {
  label: string;
  bg: string;
  fg: string;
} {
  switch (item.preferenceMode) {
    case 'SPECIFIC_VARIANT':
      return {
        label: `Produto exato: ${item.preferredVariantName ?? item.preferredVariantBrand ?? 'Selecionado'}`,
        bg: colors.tertiarySoft,
        fg: colors.tertiary,
      };
    case 'SPECIFIC_BRANDS':
      return {
        label: `Marcas: ${item.preferredBrands.join(', ')}`,
        bg: colors.secondarySoft,
        fg: colors.secondaryDark,
      };
    case 'CHEAPEST':
    default:
      return {
        label: 'Menor preço',
        bg: colors.primarySoft,
        fg: colors.primary,
      };
  }
}

export function ShoppingListDetailScreen({ route, navigation }: Props) {
  const { listId, listName } = route.params;
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [pendingEanLookup, setPendingEanLookup] = useState<EanLookupResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerError, setBannerError] = useState<string | null>(null);

  const detailQueryKey = ['shopping-list-detail', listId] as const;

  const detailQuery = useQuery({
    queryKey: detailQueryKey,
    queryFn: () => fetchShoppingListDetail(listId),
  });

  const replenishmentQuery = useQuery({
    queryKey: ['replenishment-suggestions'],
    queryFn: () => fetchReplenishmentSuggestions(6),
  });

  const addMutation = useMutation({
    mutationFn: (payload: AddShoppingListItemPayload) => addShoppingListItem(listId, payload),
    onSuccess: () => {
      setModalVisible(false);
      setScannerVisible(false);
      setPendingEanLookup(null);
      setBannerError(null);
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    },
    onError: (error) => {
      setBannerError(error instanceof ApiError ? error.message : 'Não foi possível adicionar o item.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: ShoppingListItemStatus }) =>
      updateShoppingListItem(listId, itemId, { status }),
    onMutate: async ({ itemId, status }) => {
      setBannerError(null);
      await queryClient.cancelQueries({ queryKey: detailQueryKey });
      const previous = queryClient.getQueryData<ShoppingListDetail>(detailQueryKey);

      if (previous) {
        const nextItems = previous.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status,
                boughtAt: status === 'BOUGHT' ? new Date().toISOString() : null,
              }
            : item
        );
        queryClient.setQueryData<ShoppingListDetail>(detailQueryKey, {
          ...previous,
          items: nextItems,
        });
      }

      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(detailQueryKey, context.previous);
      }
      setBannerError(
        error instanceof ApiError
          ? `Falha ao atualizar item: ${error.message}`
          : 'Sem conexão. Alteração desfeita.'
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => deleteShoppingListItem(listId, itemId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    },
    onError: (error) => {
      setBannerError(error instanceof ApiError ? error.message : 'Não foi possível remover o item.');
    },
  });

  const items = detailQuery.data?.items ?? [];
  const totalCount = items.length;
  const boughtCount = items.filter((item) => item.status === 'BOUGHT').length;
  const remainingCount = totalCount - boughtCount;
  const progressPct = totalCount > 0 ? Math.round((boughtCount / totalCount) * 100) : 0;

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return items;
    }
    return items.filter(
      (item) =>
        item.canonicalProductName.toLowerCase().includes(q) ||
        item.preferredBrands.some((b) => b.toLowerCase().includes(q)) ||
        (item.preferredVariantName ?? '').toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const pendingItems = filteredItems.filter((item) => item.status === 'PENDING');
  const boughtItems = filteredItems.filter((item) => item.status === 'BOUGHT');
  const pendingCanonicalIds = useMemo(
    () => new Set(items.filter((i) => i.status === 'PENDING').map((i) => i.canonicalProductId)),
    [items]
  );
  const availableSuggestions = useMemo(
    () =>
      (replenishmentQuery.data ?? []).filter(
        (suggestion) => !pendingCanonicalIds.has(suggestion.canonicalProductId)
      ),
    [replenishmentQuery.data, pendingCanonicalIds]
  );

  function renderItemCard(item: ShoppingListItem) {
    const isBought = item.status === 'BOUGHT';
    const nextStatus: ShoppingListItemStatus = isBought ? 'PENDING' : 'BOUGHT';
    const badge = getPreferenceBadge(item);

    return (
      <View key={item.id} style={[styles.itemCard, isBought && styles.itemCardBought]}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isBought }}
          style={styles.checkArea}
          onPress={() => toggleMutation.mutate({ itemId: item.id, status: nextStatus })}
        >
          <View style={[styles.checkboxCircle, isBought && styles.checkboxCircleChecked]}>
            {isBought ? <Ionicons name="checkmark" size={18} color={colors.surface} /> : null}
          </View>

          <View style={styles.itemTextGroup}>
            <Text style={[styles.itemName, isBought && styles.itemNameBought]} numberOfLines={2}>
              {item.canonicalProductName}
            </Text>
            {!isBought ? (
              <View style={[styles.prefBadge, { backgroundColor: badge.bg }]}>
                <Text style={[styles.prefBadgeText, { color: badge.fg }]} numberOfLines={1}>
                  {badge.label}
                </Text>
              </View>
            ) : null}
          </View>
        </Pressable>

        <View style={styles.rightColumn}>
          <View style={styles.qtyPill}>
            <Text style={styles.qtyPillText}>
              {item.desiredQuantity} {item.desiredUnit}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remover ${item.canonicalProductName}`}
            style={styles.removeButton}
            onPress={() => deleteMutation.mutate(item.id)}
          >
            <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => {
              void detailQuery.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {totalCount > 0 ? (
          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <View style={styles.progressTextGroup}>
                <Text style={styles.progressTitle}>
                  {boughtCount} de {totalCount} {totalCount === 1 ? 'item' : 'itens'} no carrinho
                </Text>
                <Text style={styles.progressSubtitle}>
                  {remainingCount === 0
                    ? 'Tudo pronto! Você pegou todos os itens.'
                    : `Faltam ${remainingCount} ${remainingCount === 1 ? 'item' : 'itens'} para finalizar`}
                </Text>
              </View>
              <View style={styles.progressIconCircle}>
                <Ionicons name="basket-outline" size={24} color={colors.primary} />
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
            </View>
          </View>
        ) : null}

        {remainingCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Onde comprar mais barato"
            style={({ pressed }) => [styles.optimizeBanner, pressed && styles.pressed]}
            onPress={() => navigation.navigate('OptimizeList', { listId, listName })}
          >
            <View style={styles.optimizeIconCircle}>
              <Ionicons name="compass-outline" size={24} color={colors.surface} />
            </View>
            <View style={styles.optimizeTextGroup}>
              <Text style={styles.optimizeTitle}>Onde comprar mais barato?</Text>
              <Text style={styles.optimizeSubtitle}>
                Compare mercados de SCS com distância e marcas
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.primary} />
          </Pressable>
        ) : null}

        {availableSuggestions.length > 0 ? (
          <View style={styles.replenishSection}>
            <View style={styles.replenishHeader}>
              <Ionicons name="refresh-circle-outline" size={18} color={colors.tertiary} />
              <Text style={styles.replenishTitle}>Hora de repor?</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.replenishScroll}
            >
              {availableSuggestions.map((suggestion) => (
                <Pressable
                  key={suggestion.canonicalProductId}
                  accessibilityRole="button"
                  accessibilityLabel={`Adicionar ${suggestion.canonicalProductName} na lista`}
                  style={({ pressed }) => [
                    styles.replenishChip,
                    suggestion.dueNow && styles.replenishChipDue,
                    pressed && styles.pressed,
                  ]}
                  onPress={() =>
                    addMutation.mutate({
                      canonicalProductId: suggestion.canonicalProductId,
                      desiredQuantity: suggestion.suggestedQuantity,
                      desiredUnit: suggestion.suggestedUnit,
                      preferenceMode: 'CHEAPEST',
                    })
                  }
                >
                  <View style={styles.replenishChipText}>
                    <Text style={styles.replenishName} numberOfLines={1}>
                      {suggestion.canonicalProductName}
                    </Text>
                    <Text style={styles.replenishMeta}>
                      A cada ~{suggestion.averageIntervalDays}d • há {suggestion.daysSinceLastPurchase}d
                    </Text>
                  </View>
                  <View style={styles.replenishAddCircle}>
                    <Ionicons name="add" size={16} color={colors.surface} />
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.actionRow}>
          <View style={styles.searchShell}>
            <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar produto..."
              placeholderTextColor={colors.textMuted}
            />
            {searchQuery.length > 0 ? (
              <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bipar código de barras"
            style={({ pressed }) => [styles.scanButton, pressed && styles.pressed]}
            onPress={() => setScannerVisible(true)}
          >
            <Ionicons name="barcode-outline" size={22} color={colors.primaryDark} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
            onPress={() => setModalVisible(true)}
          >
            <Ionicons name="add" size={20} color={colors.surface} />
            <Text style={styles.addButtonText}>Adicionar</Text>
          </Pressable>
        </View>

        {bannerError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>{bannerError}</Text>
          </View>
        ) : null}

        {detailQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : detailQuery.isError ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Não foi possível carregar os itens da lista.'}
            </Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="cart-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Sua lista está vazia</Text>
            <Text style={styles.emptyBody}>
              Toque em "+ Adicionar item" acima para incluir produtos e escolher entre menor preço ou marcas favoritas.
            </Text>
          </View>
        ) : filteredItems.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Nenhum item encontrado</Text>
            <Text style={styles.emptyBody}>Tente buscar por outro nome ou marca.</Text>
          </View>
        ) : (
          <>
            {pendingItems.length > 0 ? (
              <View style={styles.section}>
                {pendingItems.map(renderItemCard)}
              </View>
            ) : null}

            {boughtItems.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.dividerRow}>
                  <Text style={styles.dividerTitle}>NO CARRINHO ({boughtItems.length})</Text>
                  <View style={styles.dividerLine} />
                </View>
                {boughtItems.map(renderItemCard)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <AddListItemModal
        visible={modalVisible}
        isSubmitting={addMutation.isPending}
        onClose={() => setModalVisible(false)}
        onSubmit={(payload) => addMutation.mutate(payload)}
      />

      <BarcodeScannerModal
        visible={scannerVisible}
        isSubmitting={addMutation.isPending}
        onClose={() => setScannerVisible(false)}
        onAddItem={(payload) => addMutation.mutate(payload)}
        onNotFound={(lookup) => {
          setScannerVisible(false);
          setBannerError(null);
          setPendingEanLookup(lookup);
        }}
      />

      <QuickVariantRegisterModal
        visible={Boolean(pendingEanLookup)}
        lookup={pendingEanLookup}
        onClose={() => setPendingEanLookup(null)}
        onRegisteredAndAdd={(payload) => addMutation.mutate(payload)}
      />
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
  progressCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 4,
    ...shadows.card,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressTextGroup: {
    flex: 1,
    gap: 2,
  },
  progressTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
  },
  progressSubtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  progressIconCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  optimizeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    minHeight: 68,
    ...shadows.card,
  },
  optimizeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optimizeTextGroup: {
    flex: 1,
    gap: 2,
  },
  optimizeTitle: {
    color: colors.primaryDark,
    fontFamily: fonts.extraBold,
    fontSize: typography.bodyLarge,
  },
  optimizeSubtitle: {
    color: colors.primary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  replenishSection: {
    gap: spacing.xs + 2,
  },
  replenishHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 2,
  },
  replenishTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  replenishScroll: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  replenishChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 54,
    ...shadows.card,
  },
  replenishChipDue: {
    backgroundColor: colors.tertiarySoft,
    borderColor: colors.primaryMuted,
  },
  replenishChipText: {
    gap: 1,
    maxWidth: 180,
  },
  replenishName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  replenishMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: 11,
  },
  replenishAddCircle: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  searchShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
    paddingVertical: 8,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    ...shadows.card,
  },
  scanButton: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primaryMuted,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  loader: {
    marginTop: spacing.xl,
  },
  section: {
    gap: spacing.sm + 2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: 2,
  },
  dividerTitle: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
    letterSpacing: 0.6,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderStrong,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm + 4,
    paddingLeft: spacing.sm + 4,
    paddingRight: spacing.sm + 2,
    gap: spacing.sm,
    ...shadows.card,
  },
  itemCardBought: {
    opacity: 0.68,
    backgroundColor: '#FCFBFA',
  },
  checkArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    minHeight: 52,
  },
  checkboxCircle: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  checkboxCircleChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  itemTextGroup: {
    flex: 1,
    gap: 6,
  },
  itemName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  itemNameBought: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
    fontFamily: fonts.medium,
  },
  prefBadge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  prefBadgeText: {
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  rightColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  qtyPill: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
  },
  qtyPillText: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  removeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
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
  emptyBody: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    lineHeight: 22,
    textAlign: 'center',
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
    opacity: 0.85,
  },
});
