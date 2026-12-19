import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '../api/httpClient';
import {
  createShoppingList,
  deleteShoppingList,
  fetchShoppingLists,
  type ShoppingListStatus,
  type ShoppingListSummary,
  updateShoppingList,
} from '../api/shoppingListApi';
import { BrandMark } from '../components/BrandMark';
import type { ListsStackParamList } from '../navigation/types';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

type Props = NativeStackScreenProps<ListsStackParamList, 'ListsHome'>;

export function ListsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ShoppingListStatus>('ACTIVE');
  const [newListName, setNewListName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const listsQuery = useQuery({
    queryKey: ['shopping-lists', statusFilter],
    queryFn: () => fetchShoppingLists(statusFilter),
  });

  const createMutation = useMutation({
    mutationFn: (name: string) => createShoppingList(name),
    onSuccess: (created) => {
      setNewListName('');
      setFeedback(null);
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
      navigation.navigate('ListDetail', { listId: created.id, listName: created.name });
    },
    onError: (error) => {
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível criar a lista.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ listId, status }: { listId: string; status: ShoppingListStatus }) =>
      updateShoppingList(listId, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    },
    onError: (error) => {
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível atualizar a lista.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (listId: string) => deleteShoppingList(listId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    },
    onError: (error) => {
      setFeedback(error instanceof ApiError ? error.message : 'Não foi possível excluir a lista.');
    },
  });

  function handleCreateList() {
    const trimmed = newListName.trim();
    if (trimmed.length < 2) {
      setFeedback('Digite um nome com pelo menos 2 caracteres.');
      return;
    }
    setFeedback(null);
    createMutation.mutate(trimmed);
  }

  function confirmDelete(list: ShoppingListSummary) {
    Alert.alert(
      'Excluir lista',
      `Deseja realmente excluir "${list.name}" e todos os seus itens?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(list.id),
        },
      ]
    );
  }

  function renderListItem({ item }: { item: ShoppingListSummary }) {
    const nextStatus: ShoppingListStatus = item.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    const total = item.pendingItemsCount + item.boughtItemsCount;
    const pct = total > 0 ? Math.round((item.boughtItemsCount / total) * 100) : 0;

    return (
      <View style={styles.card}>
        <Pressable
          accessibilityRole="button"
          style={styles.cardHeader}
          onPress={() => navigation.navigate('ListDetail', { listId: item.id, listName: item.name })}
        >
          <View style={styles.cardIcon}>
            <Ionicons name="basket-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.cardSubtitle}>
              {total === 0
                ? 'Nenhum item ainda'
                : `${item.boughtItemsCount} de ${total} no carrinho • ${item.pendingItemsCount} pendentes`}
            </Text>
            {total > 0 ? (
              <View style={styles.miniProgressTrack}>
                <View style={[styles.miniProgressFill, { width: `${pct}%` }]} />
              </View>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>

        <View style={styles.cardActions}>
          <Pressable
            accessibilityRole="button"
            style={styles.actionButton}
            onPress={() => statusMutation.mutate({ listId: item.id, status: nextStatus })}
          >
            <Ionicons
              name={item.status === 'ACTIVE' ? 'archive-outline' : 'refresh-outline'}
              size={17}
              color={colors.primary}
            />
            <Text style={styles.actionText}>
              {item.status === 'ACTIVE' ? 'Arquivar' : 'Reativar'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            style={styles.actionButton}
            onPress={() => confirmDelete(item)}
          >
            <Ionicons name="trash-outline" size={17} color={colors.error} />
            <Text style={[styles.actionText, styles.deleteText]}>Excluir</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: Math.max(insets.top + spacing.sm, spacing.md) }]}>
      <View style={styles.topHeader}>
        <BrandMark variant="inline" locationLabel="São Caetano do Sul" />
        <Text style={styles.pageTitle}>Minhas Listas</Text>
        <Text style={styles.pageSubtitle}>Organize as compras e escolha entre menor preço ou marca favorita</Text>
      </View>

      <View style={styles.createRow}>
        <View style={styles.createInputShell}>
          <Ionicons name="create-outline" size={19} color={colors.textSecondary} />
          <TextInput
            style={styles.createInput}
            value={newListName}
            onChangeText={setNewListName}
            placeholder="Nova lista (ex.: Compras da semana)"
            placeholderTextColor={colors.textMuted}
            onSubmitEditing={handleCreateList}
            editable={!createMutation.isPending}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={createMutation.isPending}
          style={({ pressed }) => [styles.createButton, pressed && styles.pressed]}
          onPress={handleCreateList}
        >
          {createMutation.isPending ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <>
              <Ionicons name="add" size={20} color={colors.surface} />
              <Text style={styles.createButtonText}>Criar</Text>
            </>
          )}
        </Pressable>
      </View>

      {feedback ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
          <Text style={styles.errorText}>{feedback}</Text>
        </View>
      ) : null}

      <View style={styles.segmentRow}>
        <Pressable
          accessibilityRole="button"
          style={[styles.segmentButton, statusFilter === 'ACTIVE' && styles.segmentActive]}
          onPress={() => setStatusFilter('ACTIVE')}
        >
          <Text style={[styles.segmentText, statusFilter === 'ACTIVE' && styles.segmentTextActive]}>
            Ativas
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[styles.segmentButton, statusFilter === 'ARCHIVED' && styles.segmentActive]}
          onPress={() => setStatusFilter('ARCHIVED')}
        >
          <Text style={[styles.segmentText, statusFilter === 'ARCHIVED' && styles.segmentTextActive]}>
            Arquivadas
          </Text>
        </Pressable>
      </View>

      {listsQuery.isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : listsQuery.isError ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
          <Text style={styles.errorText}>
            {listsQuery.error instanceof Error ? listsQuery.error.message : 'Erro ao carregar listas.'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={listsQuery.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderListItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={listsQuery.isRefetching}
              onRefresh={() => {
                void listsQuery.refetch();
              }}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Ionicons name="basket-outline" size={32} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {statusFilter === 'ACTIVE' ? 'Nenhuma lista ativa ainda' : 'Nenhuma lista arquivada'}
              </Text>
              <Text style={styles.emptyBody}>
                {statusFilter === 'ACTIVE'
                  ? 'Digite um nome acima e toque em "Criar" para montar sua primeira lista de compras.'
                  : 'As listas que você arquivar aparecerão aqui.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  topHeader: {
    gap: 4,
  },
  pageTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.heading,
    letterSpacing: -0.5,
    marginTop: spacing.xs,
  },
  pageSubtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
    lineHeight: 20,
  },
  createRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  createInputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    ...shadows.card,
  },
  createInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    color: colors.text,
    paddingVertical: 8,
  },
  createButton: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md + 2,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  createButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    padding: 4,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: colors.primary,
  },
  segmentText: {
    color: colors.textSecondary,
    fontFamily: fonts.semiBold,
    fontSize: typography.body,
  },
  segmentTextActive: {
    color: colors.surface,
    fontFamily: fonts.bold,
  },
  listContent: {
    gap: spacing.sm + 4,
    paddingBottom: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    minHeight: 52,
  },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.sm + 2,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitleGroup: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle - 1,
  },
  cardSubtitle: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  miniProgressTrack: {
    height: 6,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: 2,
  },
  miniProgressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
  },
  cardActions: {
    flexDirection: 'row',
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 2,
  },
  actionText: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  deleteText: {
    color: colors.error,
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  pressed: {
    opacity: 0.85,
  },
});
