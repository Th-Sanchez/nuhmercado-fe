import type { BaseUnit } from './catalogApi';
import { httpClient } from './httpClient';
import type { PreferenceMode } from './shoppingListApi';

export type PriceFreshness = 'HIGH' | 'MEDIUM' | 'LOW' | 'EXPIRED';
export type PriceSource = 'RECEIPT_SCAN' | 'MANUAL' | 'FLYER_OCR' | 'EXTERNAL_API';
export type BasketItemPricingStatus = 'MATCHED' | 'ESTIMATED' | 'UNAVAILABLE';

export interface OptimizedItemBreakdown {
  shoppingListItemId: string;
  canonicalProductId: string;
  canonicalProductName: string;
  desiredQuantity: number;
  desiredUnit: string;
  baseUnit: BaseUnit;
  desiredBaseQuantity: number;
  preferenceMode: PreferenceMode;
  status: BasketItemPricingStatus;
  estimated: boolean;
  calculatedPrice: number | null;
  normalizedUnitPrice: number | null;
  matchedVariantId: string | null;
  matchedVariantName: string | null;
  matchedBrand: string | null;
  packagePrice: number | null;
  promo: boolean;
  observedAt: string | null;
  ageInDays: number | null;
  freshness: PriceFreshness | null;
}

export interface StoreOptimizationOption {
  storeId: string;
  storeName: string;
  chainName: string | null;
  address: string;
  city: string;
  distanceKm: number | null;
  roundTripDistanceKm: number | null;
  estimatedOneWayMinutes: number | null;
  estimatedRoundTripMinutes: number | null;
  itemsSubtotal: number;
  travelCost: number;
  timeCost: number;
  effectiveCost: number;
  totalPendingItems: number;
  matchedItemsCount: number;
  estimatedItemsCount: number;
  unavailableItemsCount: number;
  coveragePercent: number;
  eligible: boolean;
  averageRating?: number | null;
  ratingsCount?: number;
  items: OptimizedItemBreakdown[];
}

export interface SplitStoreStop {
  stopOrder: number;
  storeId: string;
  storeName: string;
  chainName: string | null;
  address: string;
  city: string;
  itemsCount: number;
  matchedItemsCount: number;
  estimatedItemsCount: number;
  unavailableItemsCount: number;
  itemsSubtotal: number;
  averageRating?: number | null;
  ratingsCount?: number;
  items: OptimizedItemBreakdown[];
}

export interface SplitOptimizationOption {
  stops: SplitStoreStop[];
  totalRouteDistanceKm: number | null;
  estimatedTotalMinutes: number | null;
  itemsSubtotal: number;
  travelCost: number;
  timeCost: number;
  secondStopPenalty: number;
  effectiveCost: number;
  savingsVsBestSingleStore: number;
  minSplitSavingsThreshold: number;
  recommended: boolean;
  totalPendingItems: number;
  matchedItemsCount: number;
  estimatedItemsCount: number;
  unavailableItemsCount: number;
  coveragePercent: number;
}

export interface OptimizeListResponse {
  shoppingListId: string;
  shoppingListName: string;
  totalPendingItems: number;
  originLatitude: number | null;
  originLongitude: number | null;
  maxRadiusKm: number;
  costPerKm: number;
  timePenaltyPerMin: number;
  savingsVsAverage: number | null;
  savingsVsWorst: number | null;
  bestStore: StoreOptimizationOption | null;
  eligibleStores: StoreOptimizationOption[];
  insufficientCoverageStores: StoreOptimizationOption[];
  minSplitSavings: number;
  minRating?: number | null;
  bestSplitOption: SplitOptimizationOption | null;
}

export interface OptimizeListParams {
  lat?: number;
  lng?: number;
  maxRadiusKm?: number;
  costPerKm?: number;
  timePenaltyPerMin?: number;
  minSplitSavings?: number;
  secondStopPenalty?: number;
  minRating?: number;
}

export interface PriceOffer {
  id: string;
  storeId: string;
  storeName: string;
  storeCity: string;
  productVariantId: string;
  variantName: string;
  brand: string;
  packageQuantity: number;
  packageUnit: string;
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  price: number;
  normalizedUnitPrice: number;
  promo: boolean;
  source: PriceSource;
  observedAt: string;
  ageInDays: number;
  freshness: PriceFreshness;
}

export interface ProductOffersResponse {
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  offersCount: number;
  lowestNormalizedPrice: number | null;
  offers: PriceOffer[];
}

export interface ManualPriceObservationPayload {
  storeId: string;
  productVariantId: string;
  price: number;
  promo: boolean;
  observedAt?: string;
}

export function optimizeShoppingList(
  listId: string,
  params?: OptimizeListParams
): Promise<OptimizeListResponse> {
  const query = new URLSearchParams();
  if (params?.lat !== undefined && params?.lng !== undefined) {
    query.set('lat', String(params.lat));
    query.set('lng', String(params.lng));
  }
  if (params?.maxRadiusKm !== undefined) {
    query.set('maxRadiusKm', String(params.maxRadiusKm));
  }
  if (params?.costPerKm !== undefined) {
    query.set('costPerKm', String(params.costPerKm));
  }
  if (params?.timePenaltyPerMin !== undefined) {
    query.set('timePenaltyPerMin', String(params.timePenaltyPerMin));
  }
  if (params?.minSplitSavings !== undefined) {
    query.set('minSplitSavings', String(params.minSplitSavings));
  }
  if (params?.secondStopPenalty !== undefined) {
    query.set('secondStopPenalty', String(params.secondStopPenalty));
  }
  if (params?.minRating !== undefined) {
    query.set('minRating', String(params.minRating));
  }
  const suffix = query.toString();
  return httpClient.get<OptimizeListResponse>(
    `/api/v1/shopping-lists/${listId}/optimize${suffix ? `?${suffix}` : ''}`
  );
}

export function fetchProductOffers(
  canonicalProductId: string,
  includeExpired = false
): Promise<ProductOffersResponse> {
  return httpClient.get<ProductOffersResponse>(
    `/api/v1/pricing/products/${canonicalProductId}/offers?includeExpired=${String(includeExpired)}`
  );
}

export function recordManualPrice(
  payload: ManualPriceObservationPayload
): Promise<PriceOffer> {
  return httpClient.post<PriceOffer>('/api/v1/pricing/observations/manual', payload);
}
