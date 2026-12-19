import { httpClient } from './httpClient';
import type { ReceiptDetail, ReceiptStatus } from './receiptApi';

export type BaseUnit = 'KG' | 'L' | 'UN';

export interface ReceiptSummary {
  id: string;
  storeId: string | null;
  storeName: string | null;
  purchasedAt: string | null;
  totalAmount: number;
  itemsCount: number;
  status: ReceiptStatus;
}

export interface ReceiptHistoryPage {
  content: ReceiptSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface StoreSpendingBreakdown {
  storeId: string | null;
  storeName: string;
  receiptCount: number;
  totalSpent: number;
  percentageOfTotal: number;
}

export interface MonthlySpendingSummary {
  year: number;
  month: number;
  totalSpent: number;
  receiptCount: number;
  averageTicket: number;
  byStore: StoreSpendingBreakdown[];
}

export interface ProductPriceVariation {
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  latestNormalizedPrice: number;
  latestPackagePrice: number;
  latestVariantName: string;
  latestStoreName: string;
  latestObservedAt: string;
  previousNormalizedPrice: number | null;
  previousObservedAt: string | null;
  variationPercent: number | null;
  observationCount: number;
}

export interface PriceHistoryPoint {
  observedAt: string;
  storeName: string;
  variantName: string;
  packagePrice: number;
  normalizedUnitPrice: number;
  promo: boolean;
}

export interface ProductPriceHistoryDetail {
  canonicalProductId: string;
  canonicalProductName: string;
  baseUnit: BaseUnit;
  latestNormalizedPrice: number | null;
  previousNormalizedPrice: number | null;
  variationPercent: number | null;
  points: PriceHistoryPoint[];
}

export interface FetchReceiptHistoryParams {
  year?: number;
  month?: number;
  storeId?: string;
  page?: number;
  size?: number;
}

export function fetchReceiptHistory(params: FetchReceiptHistoryParams = {}): Promise<ReceiptHistoryPage> {
  const query = new URLSearchParams();
  if (params.year !== undefined && params.month !== undefined) {
    query.set('year', String(params.year));
    query.set('month', String(params.month));
  }
  if (params.storeId) {
    query.set('storeId', params.storeId);
  }
  query.set('page', String(params.page ?? 0));
  query.set('size', String(params.size ?? 20));
  return httpClient.get<ReceiptHistoryPage>(`/api/v1/receipts?${query.toString()}`);
}

export function fetchReceiptDetail(receiptId: string): Promise<ReceiptDetail> {
  return httpClient.get<ReceiptDetail>(`/api/v1/receipts/${receiptId}`);
}

export function fetchMonthlySpending(year: number, month: number): Promise<MonthlySpendingSummary> {
  const query = new URLSearchParams({
    year: String(year),
    month: String(month),
  });
  return httpClient.get<MonthlySpendingSummary>(`/api/v1/receipts/summary/monthly?${query.toString()}`);
}

export function fetchPriceVariations(limit = 20): Promise<ProductPriceVariation[]> {
  return httpClient.get<ProductPriceVariation[]>(`/api/v1/receipts/price-variations?limit=${limit}`);
}

export function fetchProductPriceHistory(canonicalProductId: string): Promise<ProductPriceHistoryDetail> {
  return httpClient.get<ProductPriceHistoryDetail>(`/api/v1/receipts/price-variations/${canonicalProductId}`);
}
