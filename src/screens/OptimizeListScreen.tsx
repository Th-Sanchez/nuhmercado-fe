import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useMemo, useState } from 'react';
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
  optimizeShoppingList,
  type StoreOptimizationOption,
} from '../api/pricingApi';
import { useAuth } from '../auth/AuthContext';
import { SplitPlanDetailModal } from '../components/SplitPlanDetailModal';
import { StoreBasketDetailModal } from '../components/StoreBasketDetailModal';
import { StoreReviewsModal } from '../components/StoreReviewsModal';
import {
  findMatchingNeighborhood,
  roundCoordinate,
} from '../constants/scsNeighborhoods';
import type { ListsStackParamList } from '../navigation/types';
import { colors, fonts, radius, shadows, spacing, typography } from '../theme/tokens';

type Props = NativeStackScreenProps<ListsStackParamList, 'OptimizeList'>;

function formatCurrency(value: number | null | undefined): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatDistance(km: number | null | undefined): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km)) {
    return null;
  }
  return `${km.toFixed(1).replace('.', ',')} km`;
}

function formatCoverageLabel(store: StoreOptimizationOption): string {
  const priced = store.matchedItemsCount + store.estimatedItemsCount;
  const base = `${priced} de ${store.totalPendingItems} ${
    store.totalPendingItems === 1 ? 'item' : 'itens'
  }`;
  if (store.estimatedItemsCount > 0) {
    return `${base} (${store.estimatedItemsCount} ${
      store.estimatedItemsCount === 1 ? 'estimado' : 'estimados'
    })`;
  }
  return base;
}

const MIN_RATING_OPTIONS: readonly { label: string; value: number | null }[] = [
  { label: 'Qualquer nota', value: null },
  { label: '★ 3,5+', value: 3.5 },
  { label: '★ 4,0+', value: 4.0 },
  { label: '★ 4,5+', value: 4.5 },
];

export function OptimizeListScreen({ route }: Props) {
  const { listId, listName } = route.params;
  const { user } = useAuth();
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [splitModalVisible, setSplitModalVisible] = useState(false);
  const [reviewTargetStore, setReviewTargetStore] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [originMode, setOriginMode] = useState<'saved' | 'gps'>('saved');
  const [minRating, setMinRating] = useState<number | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const savedNeighborhood = findMatchingNeighborhood(
    user?.defaultLatitude,
    user?.defaultLongitude
  );

  const activeParams = {
    ...(originMode === 'gps' && gpsCoords
      ? { lat: gpsCoords.lat, lng: gpsCoords.lng }
      : {}),
    ...(minRating !== null ? { minRating } : {}),
  };
  const hasParams = Object.keys(activeParams).length > 0;

  const originKey =
    originMode === 'gps' && gpsCoords
      ? `gps:${gpsCoords.lat.toFixed(4)}:${gpsCoords.lng.toFixed(4)}`
      : `saved:${user?.defaultLatitude ?? 'none'}:${user?.defaultLongitude ?? 'none'}`;

  const optimizeQuery = useQuery({
    queryKey: ['optimize-list', listId, originKey, minRating ?? 'any'],
    queryFn: () => optimizeShoppingList(listId, hasParams ? activeParams : undefined),
  });

  async function handleSelectGps() {
    setGpsError(null);
    setIsLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setGpsError(
          'Permissão de GPS negada. Usando seu endereço salvo como ponto de partida.'
        );
        setOriginMode('saved');
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setGpsCoords({
        lat: roundCoordinate(position.coords.latitude),
        lng: roundCoordinate(position.coords.longitude),
      });
      setOriginMode('gps');
    } catch {
      setGpsError(
        'Não foi possível obter sua localização agora. Mantendo seu endereço salvo.'
      );
      setOriginMode('saved');
    } finally {
      setIsLocating(false);
    }
  }

  const data = optimizeQuery.data;
  const bestStore = data?.bestStore ?? null;
  const otherEligibleStores = data?.eligibleStores.slice(1) ?? [];
  const insufficientStores = data?.insufficientCoverageStores ?? [];
  const hasOrigin =
    data?.originLatitude !== null &&
    data?.originLatitude !== undefined &&
    data?.originLongitude !== null &&
    data?.originLongitude !== undefined;

  const selectedStore = useMemo(() => {
    if (!selectedStoreId || !data) {
      return null;
    }
    return (
      data.eligibleStores.find((s) => s.storeId === selectedStoreId) ??
      data.insufficientCoverageStores.find((s) => s.storeId === selectedStoreId) ??
      null
    );
  }, [data, selectedStoreId]);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={optimizeQuery.isRefetching}
            onRefresh={() => {
              void optimizeQuery.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        <View style={styles.headerBlock}>
          <Text style={styles.listTitle} numberOfLines={2}>
            {listName}
          </Text>
          {data ? (
            <Text style={styles.paramsSummary}>
              Raio de {data.maxRadiusKm.toFixed(0)} km • Deslocamento{' '}
              {formatCurrency(data.costPerKm)}/km
              {data.timePenaltyPerMin > 0
                ? ` • Tempo ${formatCurrency(data.timePenaltyPerMin)}/min`
                : ''}
            </Text>
          ) : null}
        </View>

        <View style={styles.originToggleRow}>
          <Pressable
            accessibilityRole="button"
            style={[
              styles.originPill,
              originMode === 'saved' && styles.originPillActive,
            ]}
            onPress={() => {
              setGpsError(null);
              setOriginMode('saved');
            }}
          >
            <Ionicons
              name="home-outline"
              size={16}
              color={originMode === 'saved' ? colors.surface : colors.textSecondary}
            />
            <Text
              style={[
                styles.originPillText,
                originMode === 'saved' && styles.originPillTextActive,
              ]}
              numberOfLines={1}
            >
              {savedNeighborhood ? savedNeighborhood.name : 'Endereço salvo'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={isLocating}
            style={[
              styles.originPill,
              originMode === 'gps' && styles.originPillActive,
            ]}
            onPress={() => {
              void handleSelectGps();
            }}
          >
            {isLocating ? (
              <ActivityIndicator
                size="small"
                color={originMode === 'gps' ? colors.surface : colors.primary}
              />
            ) : (
              <Ionicons
                name="locate-outline"
                size={16}
                color={originMode === 'gps' ? colors.surface : colors.textSecondary}
              />
            )}
            <Text
              style={[
                styles.originPillText,
                originMode === 'gps' && styles.originPillTextActive,
              ]}
              numberOfLines={1}
            >
              {isLocating ? 'Localizando...' : 'Usar GPS agora'}
            </Text>
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.ratingFilterRow}
        >
          {MIN_RATING_OPTIONS.map((option) => {
            const active = minRating === option.value;
            return (
              <Pressable
                key={option.label}
                accessibilityRole="button"
                style={[styles.ratingChip, active && styles.ratingChipActive]}
                onPress={() => setMinRating(option.value)}
              >
                <Text
                  style={[styles.ratingChipText, active && styles.ratingChipTextActive]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {gpsError ? (
          <View style={styles.gpsWarningBanner}>
            <Ionicons name="alert-circle-outline" size={18} color={colors.secondaryDark} />
            <Text style={styles.gpsWarningText}>{gpsError}</Text>
          </View>
        ) : null}

        {data && !hasOrigin ? (
          <View style={styles.infoBanner}>
            <Ionicons name="location-outline" size={20} color={colors.tertiary} />
            <Text style={styles.infoBannerText}>
              Configure seu bairro no Perfil ou toque em "Usar GPS agora" para incluir a distância até os mercados.
            </Text>
          </View>
        ) : null}

        {optimizeQuery.isLoading ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.helperText}>Comparando preços nos mercados...</Text>
          </View>
        ) : optimizeQuery.isError ? (
          <View style={styles.errorCard}>
            <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
            <Text style={styles.errorTitle}>Não foi possível calcular o ranking</Text>
            <Text style={styles.errorText}>
              {optimizeQuery.error instanceof ApiError
                ? optimizeQuery.error.message
                : 'Verifique sua conexão e tente novamente.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              onPress={() => {
                void optimizeQuery.refetch();
              }}
            >
              <Text style={styles.retryButtonText}>Tentar novamente</Text>
            </Pressable>
          </View>
        ) : data && data.totalPendingItems === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Ionicons name="checkmark-done-outline" size={32} color={colors.primary} />
            </View>
            <Text style={styles.emptyTitle}>Todos os itens já foram comprados</Text>
            <Text style={styles.emptyBody}>
              Adicione novos itens pendentes na lista para comparar onde compensa mais comprar.
            </Text>
          </View>
        ) : (
          <>
            {bestStore ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ver itens de ${bestStore.storeName}`}
                style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}
                onPress={() => setSelectedStoreId(bestStore.storeId)}
              >
                <View pointerEvents="none" style={styles.heroCircleLarge} />
                <View pointerEvents="none" style={styles.heroCircleSmall} />

                <View style={styles.heroTopRow}>
                  <View style={styles.bestBadge}>
                    <Ionicons name="trophy" size={14} color={colors.primaryDark} />
                    <Text style={styles.bestBadgeText}>Melhor opção • #1</Text>
                  </View>
                  {formatDistance(bestStore.distanceKm) ? (
                    <View style={styles.heroDistancePill}>
                      <Ionicons name="navigate-outline" size={13} color={colors.surface} />
                      <Text style={styles.heroDistanceText}>
                        {formatDistance(bestStore.distanceKm)}
                        {bestStore.estimatedOneWayMinutes !== null
                          ? ` • ~${bestStore.estimatedOneWayMinutes} min`
                          : ''}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.heroStoreName}>{bestStore.storeName}</Text>
                <View style={styles.heroMetaRow}>
                  <Text style={styles.heroStoreMeta} numberOfLines={2}>
                    {bestStore.chainName ? `${bestStore.chainName} • ` : ''}
                    {bestStore.address}
                  </Text>
                  {bestStore.ratingsCount && bestStore.averageRating !== null && bestStore.averageRating !== undefined ? (
                    <View style={styles.heroRatingPill}>
                      <Ionicons name="star" size={12} color={colors.secondary} />
                      <Text style={styles.heroRatingText}>
                        {bestStore.averageRating.toFixed(1).replace('.', ',')} ({bestStore.ratingsCount})
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={styles.heroCostLabel}>Custo efetivo estimado</Text>
                <Text style={styles.heroCostValue}>
                  {formatCurrency(bestStore.effectiveCost)}
                </Text>

                <Text style={styles.heroBreakdown}>
                  Itens {formatCurrency(bestStore.itemsSubtotal)}
                  {bestStore.travelCost > 0
                    ? ` + Deslocamento ${formatCurrency(bestStore.travelCost)}`
                    : ''}
                  {bestStore.timeCost > 0
                    ? ` + Tempo ${formatCurrency(bestStore.timeCost)}`
                    : ''}
                </Text>

                {data?.savingsVsWorst !== null &&
                data?.savingsVsWorst !== undefined &&
                data.savingsVsWorst > 0 ? (
                  <View style={styles.savingsPill}>
                    <Ionicons name="trending-down-outline" size={15} color={colors.primaryDark} />
                    <Text style={styles.savingsPillText}>
                      Economize até {formatCurrency(data.savingsVsWorst)} vs. opção mais cara
                    </Text>
                  </View>
                ) : data?.savingsVsAverage !== null &&
                  data?.savingsVsAverage !== undefined &&
                  data.savingsVsAverage > 0 ? (
                  <View style={styles.savingsPill}>
                    <Ionicons name="trending-down-outline" size={15} color={colors.primaryDark} />
                    <Text style={styles.savingsPillText}>
                      Economize {formatCurrency(data.savingsVsAverage)} vs. média da região
                    </Text>
                  </View>
                ) : null}

                <View style={styles.heroCoverageBlock}>
                  <View style={styles.heroCoverageHeader}>
                    <Text style={styles.heroCoverageLabel}>{formatCoverageLabel(bestStore)}</Text>
                    <Text style={styles.heroCoveragePct}>
                      {Math.round(bestStore.coveragePercent)}%
                    </Text>
                  </View>
                  <View style={styles.heroCoverageTrack}>
                    <View
                      style={[
                        styles.heroCoverageFill,
                        { width: `${Math.min(Math.max(bestStore.coveragePercent, 0), 100)}%` },
                      ]}
                    />
                  </View>
                </View>

                <View style={styles.heroTapHint}>
                  <Text style={styles.heroTapHintText}>Toque para ver item a item</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.surface} />
                </View>
              </Pressable>
            ) : (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Ionicons
                    name={minRating !== null ? 'star-outline' : 'pricetags-outline'}
                    size={32}
                    color={colors.secondary}
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {minRating !== null
                    ? `Nenhum mercado atingiu nota ★ ${minRating.toFixed(1).replace('.', ',')}+`
                    : 'Ainda faltam preços recentes'}
                </Text>
                <Text style={styles.emptyBody}>
                  {minRating !== null
                    ? 'Tente reduzir ou remover o filtro de nota mínima para ver os mercados disponíveis.'
                    : 'Nenhum mercado atingiu 50% de cobertura para esta lista. Escaneie uma notinha fiscal ou informe preços manualmente para comparar.'}
                </Text>
                {minRating !== null ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.retryButton}
                    onPress={() => setMinRating(null)}
                  >
                    <Text style={styles.retryButtonText}>Remover filtro de nota</Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            {data?.bestSplitOption && bestStore ? (
              data.bestSplitOption.recommended ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver compra dividida em 2 mercados"
                  style={({ pressed }) => [styles.splitCardRecommended, pressed && styles.pressed]}
                  onPress={() => setSplitModalVisible(true)}
                >
                  <View style={styles.splitHeaderRow}>
                    <View style={styles.splitBadgeRecommended}>
                      <Ionicons name="git-branch-outline" size={14} color={colors.tertiary} />
                      <Text style={styles.splitBadgeRecommendedText}>
                        Compensa dividir • 2 mercados
                      </Text>
                    </View>
                    {formatDistance(data.bestSplitOption.totalRouteDistanceKm) ? (
                      <Text style={styles.splitDistanceMeta}>
                        {formatDistance(data.bestSplitOption.totalRouteDistanceKm)}
                        {data.bestSplitOption.estimatedTotalMinutes !== null
                          ? ` • ~${data.bestSplitOption.estimatedTotalMinutes} min`
                          : ''}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.splitCompareRow}>
                    <View style={styles.splitCompareCol}>
                      <Text style={styles.splitCompareLabel}>1 mercado</Text>
                      <Text style={styles.splitCompareMuted}>
                        {formatCurrency(bestStore.effectiveCost)}
                      </Text>
                    </View>
                    <Ionicons name="arrow-forward" size={18} color={colors.textMuted} />
                    <View style={styles.splitCompareCol}>
                      <Text style={styles.splitCompareLabelActive}>2 mercados</Text>
                      <Text style={styles.splitCompareValue}>
                        {formatCurrency(data.bestSplitOption.effectiveCost)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.splitSavingsPill}>
                    <Ionicons name="trending-down-outline" size={15} color={colors.primaryDark} />
                    <Text style={styles.splitSavingsText}>
                      Economia líquida de{' '}
                      {formatCurrency(data.bestSplitOption.savingsVsBestSingleStore)}
                    </Text>
                  </View>

                  <Text style={styles.splitRouteNames} numberOfLines={1}>
                    {data.bestSplitOption.stops.map((s) => s.storeName).join(' → ')}
                  </Text>

                  <View style={styles.splitFooter}>
                    <Text style={styles.splitFooterText}>Ver lista dividida por parada</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.tertiary} />
                  </View>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver comparativo com 2 mercados"
                  style={({ pressed }) => [styles.splitCardNeutral, pressed && styles.pressed]}
                  onPress={() => setSplitModalVisible(true)}
                >
                  <View style={styles.splitNeutralIcon}>
                    <Ionicons name="checkmark-circle-outline" size={20} color={colors.primary} />
                  </View>
                  <View style={styles.splitNeutralTextGroup}>
                    <Text style={styles.splitNeutralTitle}>1 mercado único compensa mais</Text>
                    <Text style={styles.splitNeutralBody}>
                      {data.bestSplitOption.savingsVsBestSingleStore > 0
                        ? `Dividir economizaria ${formatCurrency(
                            data.bestSplitOption.savingsVsBestSingleStore
                          )}, abaixo do seu mínimo de ${formatCurrency(
                            data.bestSplitOption.minSplitSavingsThreshold
                          )}.`
                        : 'Dividir em 2 mercados sairia mais caro considerando o deslocamento.'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Pressable>
              )
            ) : null}

            {otherEligibleStores.length > 0 ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Outras opções</Text>
                {otherEligibleStores.map((store, index) => {
                  const rank = index + 2;
                  const diff = bestStore ? store.effectiveCost - bestStore.effectiveCost : 0;
                  const distanceLabel = formatDistance(store.distanceKm);
                  return (
                    <Pressable
                      key={store.storeId}
                      accessibilityRole="button"
                      accessibilityLabel={`Ver itens de ${store.storeName}`}
                      style={({ pressed }) => [styles.storeCard, pressed && styles.pressed]}
                      onPress={() => setSelectedStoreId(store.storeId)}
                    >
                      <View style={styles.storeCardTop}>
                        <View style={styles.rankBadge}>
                          <Text style={styles.rankBadgeText}>#{rank}</Text>
                        </View>
                        <View style={styles.storeInfo}>
                          <Text style={styles.storeName} numberOfLines={1}>
                            {store.storeName}
                          </Text>
                          <Text style={styles.storeSub} numberOfLines={1}>
                            {distanceLabel
                              ? `${distanceLabel}${
                                  store.estimatedOneWayMinutes !== null
                                    ? ` • ~${store.estimatedOneWayMinutes} min`
                                    : ''
                                } • `
                              : ''}
                            {store.ratingsCount && store.averageRating !== null && store.averageRating !== undefined
                              ? `★ ${store.averageRating.toFixed(1).replace('.', ',')} (${store.ratingsCount}) • `
                              : ''}
                            {store.city}
                          </Text>
                        </View>
                        <View style={styles.storePriceBlock}>
                          <Text style={styles.storeEffective}>
                            {formatCurrency(store.effectiveCost)}
                          </Text>
                          {diff > 0.01 ? (
                            <Text style={styles.storeDiff}>+{formatCurrency(diff)}</Text>
                          ) : null}
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                      </View>

                      <View style={styles.coverageRow}>
                        <Text style={styles.coverageLabel}>{formatCoverageLabel(store)}</Text>
                        <Text style={styles.coveragePct}>{Math.round(store.coveragePercent)}%</Text>
                      </View>
                      <View style={styles.coverageTrack}>
                        <View
                          style={[
                            styles.coverageFill,
                            { width: `${Math.min(Math.max(store.coveragePercent, 0), 100)}%` },
                          ]}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {insufficientStores.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitleMuted}>Dados insuficientes (&lt; 50%)</Text>
                </View>
                <Text style={styles.sectionNote}>
                  Esses mercados ainda têm poucos preços registrados para a sua lista.
                </Text>
                {insufficientStores.map((store) => {
                  const distanceLabel = formatDistance(store.distanceKm);
                  return (
                    <Pressable
                      key={store.storeId}
                      accessibilityRole="button"
                      accessibilityLabel={`Informar preços em ${store.storeName}`}
                      style={({ pressed }) => [styles.insufficientCard, pressed && styles.pressed]}
                      onPress={() => setSelectedStoreId(store.storeId)}
                    >
                      <View style={styles.storeCardTop}>
                        <View style={styles.insufficientIcon}>
                          <Ionicons name="help-outline" size={18} color={colors.secondaryDark} />
                        </View>
                        <View style={styles.storeInfo}>
                          <Text style={styles.storeNameMuted} numberOfLines={1}>
                            {store.storeName}
                          </Text>
                          <Text style={styles.storeSub} numberOfLines={1}>
                            {distanceLabel ? `${distanceLabel} • ` : ''}
                            {store.ratingsCount && store.averageRating !== null && store.averageRating !== undefined
                              ? `★ ${store.averageRating.toFixed(1).replace('.', ',')} • `
                              : ''}
                            {formatCoverageLabel(store)}
                          </Text>
                        </View>
                        <View style={styles.insufficientBadge}>
                          <Text style={styles.insufficientBadgeText}>
                            {Math.round(store.coveragePercent)}%
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <StoreBasketDetailModal
        visible={Boolean(selectedStore)}
        store={selectedStore}
        onClose={() => setSelectedStoreId(null)}
        onOpenReviews={(storeId, storeName) => {
          setSelectedStoreId(null);
          setReviewTargetStore({ id: storeId, name: storeName });
        }}
        onPriceRecorded={() => {
          void optimizeQuery.refetch();
        }}
      />

      <StoreReviewsModal
        visible={Boolean(reviewTargetStore)}
        storeId={reviewTargetStore?.id ?? null}
        storeName={reviewTargetStore?.name}
        onClose={() => setReviewTargetStore(null)}
      />

      <SplitPlanDetailModal
        visible={splitModalVisible}
        split={data?.bestSplitOption ?? null}
        bestSingleStore={bestStore}
        onClose={() => setSplitModalVisible(false)}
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
  headerBlock: {
    gap: 2,
  },
  listTitle: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.title + 2,
    letterSpacing: -0.3,
  },
  paramsSummary: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  originToggleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  originPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
  },
  originPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  originPillText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  originPillTextActive: {
    color: colors.surface,
  },
  ratingFilterRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  ratingChip: {
    minHeight: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingChipActive: {
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondary,
  },
  ratingChipText: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  ratingChipTextActive: {
    color: colors.secondaryDark,
  },
  gpsWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.secondarySoft,
    borderColor: colors.secondaryBorder,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  gpsWarningText: {
    flex: 1,
    color: colors.secondaryDark,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
    lineHeight: 19,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.tertiarySoft,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  infoBannerText: {
    flex: 1,
    color: colors.tertiary,
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
    lineHeight: 19,
  },
  centeredBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  helperText: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.body,
  },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.xs + 2,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.elevated,
  },
  heroCircleLarge: {
    position: 'absolute',
    top: -55,
    right: -50,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroCircleSmall: {
    position: 'absolute',
    bottom: -45,
    right: 35,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: 4,
  },
  bestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
  },
  bestBadgeText: {
    color: colors.primaryDark,
    fontFamily: fonts.extraBold,
    fontSize: typography.micro,
  },
  heroDistancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  heroDistanceText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  heroStoreName: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: typography.title + 2,
    marginTop: 2,
  },
  heroStoreMeta: {
    flex: 1,
    color: 'rgba(255, 255, 255, 0.85)',
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroRatingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  heroRatingText: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.micro,
  },
  heroCostLabel: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontFamily: fonts.semiBold,
    fontSize: typography.caption + 1,
    marginTop: spacing.sm,
  },
  heroCostValue: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: 36,
    letterSpacing: -0.8,
  },
  heroBreakdown: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: fonts.medium,
    fontSize: typography.caption + 1,
  },
  savingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
    marginTop: spacing.xs,
  },
  savingsPillText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  heroCoverageBlock: {
    marginTop: spacing.sm,
    gap: 6,
  },
  heroCoverageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroCoverageLabel: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: fonts.semiBold,
    fontSize: typography.caption,
  },
  heroCoveragePct: {
    color: colors.surface,
    fontFamily: fonts.extraBold,
    fontSize: typography.caption,
  },
  heroCoverageTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    overflow: 'hidden',
  },
  heroCoverageFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  heroTapHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    marginTop: spacing.xs,
    opacity: 0.92,
  },
  heroTapHintText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.caption,
  },
  splitCardRecommended: {
    backgroundColor: colors.surface,
    borderColor: colors.tertiary,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  splitHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  splitBadgeRecommended: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.tertiarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5,
  },
  splitBadgeRecommendedText: {
    color: colors.tertiary,
    fontFamily: fonts.extraBold,
    fontSize: typography.micro,
  },
  splitDistanceMeta: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  splitCompareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: 2,
  },
  splitCompareCol: {
    flex: 1,
    gap: 1,
  },
  splitCompareLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  splitCompareLabelActive: {
    color: colors.tertiary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  splitCompareMuted: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.title - 2,
  },
  splitCompareValue: {
    color: colors.tertiary,
    fontFamily: fonts.extraBold,
    fontSize: typography.title - 2,
  },
  splitSavingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6,
  },
  splitSavingsText: {
    color: colors.primaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  splitRouteNames: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  splitFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  splitFooterText: {
    color: colors.tertiary,
    fontFamily: fonts.bold,
    fontSize: typography.caption + 1,
  },
  splitCardNeutral: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    ...shadows.card,
  },
  splitNeutralIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitNeutralTextGroup: {
    flex: 1,
    gap: 2,
  },
  splitNeutralTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  splitNeutralBody: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
    lineHeight: 18,
  },
  section: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle + 1,
  },
  sectionTitleMuted: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  sectionNote: {
    color: colors.textMuted,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
    marginTop: -4,
  },
  storeCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.card,
  },
  storeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  rankBadge: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankBadgeText: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.body,
  },
  storeInfo: {
    flex: 1,
    gap: 2,
  },
  storeName: {
    color: colors.text,
    fontFamily: fonts.bold,
    fontSize: typography.bodyLarge,
  },
  storeNameMuted: {
    color: colors.textSecondary,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  storeSub: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
  storePriceBlock: {
    alignItems: 'flex-end',
    gap: 1,
  },
  storeEffective: {
    color: colors.text,
    fontFamily: fonts.extraBold,
    fontSize: typography.subtitle,
  },
  storeDiff: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  coverageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coverageLabel: {
    color: colors.textSecondary,
    fontFamily: fonts.medium,
    fontSize: typography.micro,
  },
  coveragePct: {
    color: colors.primary,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
  },
  coverageTrack: {
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  coverageFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  insufficientCard: {
    backgroundColor: '#FCFBFA',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 4,
  },
  insufficientIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.secondarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  insufficientBadge: {
    backgroundColor: colors.secondarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  insufficientBadgeText: {
    color: colors.secondaryDark,
    fontFamily: fonts.bold,
    fontSize: typography.micro,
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
  errorCard: {
    backgroundColor: colors.errorBackground,
    borderColor: colors.errorBorder,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorTitle: {
    color: colors.error,
    fontFamily: fonts.bold,
    fontSize: typography.subtitle,
    textAlign: 'center',
  },
  errorText: {
    color: colors.error,
    fontFamily: fonts.medium,
    fontSize: typography.body,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: colors.surface,
    fontFamily: fonts.bold,
    fontSize: typography.body,
  },
  pressed: {
    opacity: 0.85,
  },
});
