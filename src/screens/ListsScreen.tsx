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
import { ApiError } from '../api/httpClient';
import {
  createShoppingList,
  deleteShoppingList,
  fetchShoppingLists,
  type ShoppingListStatus,
  type ShoppingListSummary,
  updateShoppingList,
} from '../api/shoppingListApi';
import type { ListsStackParamList } from '../navigation/types';
import { colors, radius, spacing, typography } from '../theme/tokens';

type Props = NativeStackScreenProps<ListsStackParamList, 'ListsHome'>;

export function ListsScreen({ navigation }: Props) {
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
    return (
      <View style={styles.card}>
        <Pressable
          accessibilityRole="button"
          style={styles.cardHeader}
          onPress={() => navigation.navigate('ListDetail', { listId: item.id, listName: item.name })}
        >
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            <Text style={styles.cardSubtitle}>
              {item.pendingItemsCount} a comprar • {item.boughtItemsCount} comprados
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color={colors.textSecondary} />
        </Pressable>

        <View style={styles.cardActions}>
          <Pressable
            accessibilityRole="button"
            style={styles.actionButton}
            onPress={() => statusMutation.mutate({ listId: item.id, status: nextStatus })}
          >
            <Ionicons
              name={item.status === 'ACTIVE' ? 'archive-outline' : 'refresh-outline'}
              size={18}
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
            <Ionicons name="trash-outline" size={18} color={colors.error} />
            <Text style={[styles.actionText, styles.deleteText]}>Excluir</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.createRow}>
        <TextInput
          style={styles.createInput}
          value={newListName}
          onChangeText={setNewListName}
          placeholder="Nova lista (ex.: Compras da semana)"
          placeholderTextColor={colors.textSecondary}
          onSubmitEditing={handleCreateList}
          editable={!createMutation.isPending}
        />
        <Pressable
          accessibilityRole="button"
          disabled={createMutation.isPending}
          style={({ pressed }) => [styles.createButton, pressed && styles.pressed]}
          onPress={handleCreateList}
        >
          {createMutation.isPending ? (
            <ActivityIndicator color={colors.surface} />
          ) : (
            <Text style={styles.createButtonText}>Criar</Text>
          )}
        </Pressable>
      </View>

      {feedback ? (
        <View style={styles.errorBox}>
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
          refreshControl={
            <RefreshControl
              refreshing={listsQuery.isRefetching}
              onRefresh={() => {
                void listsQuery.refetch();
              }}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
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
    padding: spacing.md,
    gap: spacing.md,
  },
  createRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  createInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    minHeight: 50,
    fontSize: typography.body,
    color: colors.text,
  },
  createButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonText: {
    color: colors.surface,
    fontSize: typography.body,
    fontWeight: '700',
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderColor: colors.border,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: colors.primary,
  },
  segmentText: {
    color: colors.textSecondary,
    fontSize: typography.body,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.surface,
  },
  listContent: {
    gap: spacing.sm,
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 48,
  },
  cardTitleGroup: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  cardSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.caption,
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
    gap: spacing.xs,
    minHeight: 36,
  },
  actionText: {
    color: colors.primary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  deleteText: {
    color: colors.error,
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
  centered: {
    flex: 1,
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
  pressed: {
    opacity: 0.85,
  },
});
