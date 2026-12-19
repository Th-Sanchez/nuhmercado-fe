import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiError } from '../api/httpClient';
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
import type { ListsStackParamList } from '../navigation/types';
import { colors, radius, spacing, typography } from '../theme/tokens';

type Props = NativeStackScreenProps<ListsStackParamList, 'ListDetail'>;

function formatPreferenceLabel(item: ShoppingListItem): string {
  switch (item.preferenceMode) {
    case 'CHEAPEST':
      return 'Qualquer marca (mais barato)';
    case 'SPECIFIC_BRANDS':
      return `Marcas: ${item.preferredBrands.join(', ')}`;
    case 'SPECIFIC_VARIANT':
      return item.preferredVariantName ?? item.preferredVariantBrand ?? 'Produto exato';
  }
}

export function ShoppingListDetailScreen({ route }: Props) {
  const { listId } = route.params;
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const detailQueryKey = ['shopping-list-detail', listId] as const;

  const detailQuery = useQuery({
    queryKey: detailQueryKey,
    queryFn: () => fetchShoppingListDetail(listId),
  });

  const addMutation = useMutation({
    mutationFn: (payload: AddShoppingListItemPayload) => addShoppingListItem(listId, payload),
    onSuccess: () => {
      setModalVisible(false);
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
  const pendingItems = items.filter((item) => item.status === 'PENDING');
  const boughtItems = items.filter((item) => item.status === 'BOUGHT');

  function renderItemCard(item: ShoppingListItem) {
    const isBought = item.status === 'BOUGHT';
    const nextStatus: ShoppingListItemStatus = isBought ? 'PENDING' : 'BOUGHT';

    return (
      <View key={item.id} style={[styles.itemCard, isBought && styles.itemCardBought]}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isBought }}
          style={styles.checkArea}
          onPress={() => toggleMutation.mutate({ itemId: item.id, status: nextStatus })}
        >
          <Ionicons
            name={isBought ? 'checkbox' : 'square-outline'}
            size={28}
            color={isBought ? colors.primary : colors.textSecondary}
          />
          <View style={styles.itemTextGroup}>
            <Text style={[styles.itemName, isBought && styles.itemNameBought]}>
              {item.canonicalProductName}
            </Text>
            <Text style={styles.itemMeta}>
              {item.desiredQuantity} {item.desiredUnit}
            </Text>
            <View style={styles.prefBadge}>
              <Text style={styles.prefBadgeText}>{formatPreferenceLabel(item)}</Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          style={styles.removeButton}
          onPress={() => deleteMutation.mutate(item.id)}
        >
          <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => {
              void detailQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {bannerError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{bannerError}</Text>
          </View>
        ) : null}

        {detailQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : detailQuery.isError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Não foi possível carregar os itens da lista.'}
            </Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Sua lista está vazia</Text>
            <Text style={styles.emptyBody}>
              Toque em "+ Adicionar item" abaixo para incluir produtos e escolher entre o mais barato ou marcas específicas.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>A comprar ({pendingItems.length})</Text>
              {pendingItems.length === 0 ? (
                <Text style={styles.sectionEmpty}>Todos os itens já foram comprados!</Text>
              ) : (
                pendingItems.map(renderItemCard)
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Comprados ({boughtItems.length})</Text>
              {boughtItems.length === 0 ? (
                <Text style={styles.sectionEmpty}>Nenhum item marcado ainda.</Text>
              ) : (
                boughtItems.map(renderItemCard)
              )}
            </View>
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          onPress={() => setModalVisible(true)}
        >
          <Ionicons name="add" size={24} color={colors.surface} />
          <Text style={styles.addButtonText}>Adicionar item</Text>
        </Pressable>
      </View>

      <AddListItemModal
        visible={modalVisible}
        isSubmitting={addMutation.isPending}
        onClose={() => setModalVisible(false)}
        onSubmit={(payload) => addMutation.mutate(payload)}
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
    gap: spacing.lg,
    paddingBottom: 96,
  },
  loader: {
    marginTop: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  sectionEmpty: {
    color: colors.textSecondary,
    fontSize: typography.body,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  itemCardBought: {
    opacity: 0.72,
  },
  checkArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  itemTextGroup: {
    flex: 1,
    gap: 4,
  },
  itemName: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: '700',
  },
  itemNameBought: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
  },
  itemMeta: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  prefBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.successBackground,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  prefBadgeText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  removeButton: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  emptyBody: {
    color: colors.textSecondary,
    fontSize: typography.body,
    lineHeight: 24,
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
  footer: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    padding: spacing.md,
  },
  addButton: {
    flexDirection: 'row',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
