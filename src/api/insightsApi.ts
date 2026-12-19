import type { BaseUnit } from './catalogApi';
import { httpClient } from './httpClient';

export interface ReplenishmentSuggestion {
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  suggestedQuantity: number;
  suggestedUnit: string;
  purchaseCount: number;
  averageIntervalDays: number;
  daysSinceLastPurchase: number;
  daysUntilDue: number;
  dueNow: boolean;
  lastPurchasedAt: string;
  lastStoreName: string;
  lastVariantName: string;
}

export interface PriceAlert {
  id: string;
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  productVariantId: string | null;
  productVariantName: string | null;
  targetNormalizedPrice: number;
  active: boolean;
  triggered: boolean;
  currentBestNormalizedPrice: number | null;
  currentBestPackagePrice: number | null;
  currentBestStoreName: string | null;
  currentBestVariantName: string | null;
  currentBestObservedAt: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface CreatePriceAlertPayload {
  canonicalProductId: string;
  productVariantId?: string;
  targetNormalizedPrice: number;
}

export function fetchReplenishmentSuggestions(limit = 6): Promise<ReplenishmentSuggestion[]> {
  return httpClient.get<ReplenishmentSuggestion[]>(
    `/api/v1/insights/replenishment?limit=${String(limit)}`
  );
}

export function fetchPriceAlerts(onlyTriggered = false): Promise<PriceAlert[]> {
  return httpClient.get<PriceAlert[]>(
    `/api/v1/price-alerts?onlyTriggered=${String(onlyTriggered)}`
  );
}

export function createPriceAlert(payload: CreatePriceAlertPayload): Promise<PriceAlert> {
  return httpClient.post<PriceAlert>('/api/v1/price-alerts', payload);
}

export function deletePriceAlert(alertId: string): Promise<void> {
  return httpClient.delete<void>(`/api/v1/price-alerts/${alertId}`);
}
