import { httpClient } from './httpClient';

export interface StoreRatingSummary {
  storeId: string;
  ratingsCount: number;
  averageRating: number | null;
  averageCleanliness: number | null;
  averageInfrastructure: number | null;
  averageProductQuality: number | null;
  averageServiceCheckout: number | null;
}

export interface StoreReviewItem {
  id: string;
  storeId: string;
  authorDisplayName: string;
  mine: boolean;
  cleanlinessRating: number;
  infrastructureRating: number;
  productQualityRating: number;
  serviceCheckoutRating: number;
  overallRating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoreReviewsOverview {
  storeId: string;
  storeName: string;
  summary: StoreRatingSummary;
  myReview: StoreReviewItem | null;
  reviews: StoreReviewItem[];
}

export interface UpsertStoreReviewPayload {
  cleanlinessRating: number;
  infrastructureRating: number;
  productQualityRating: number;
  serviceCheckoutRating: number;
  comment?: string;
}

export function fetchStoreReviews(storeId: string): Promise<StoreReviewsOverview> {
  return httpClient.get<StoreReviewsOverview>(`/api/v1/stores/${storeId}/reviews`);
}

export function upsertMyStoreReview(
  storeId: string,
  payload: UpsertStoreReviewPayload
): Promise<StoreReviewItem> {
  return httpClient.put<StoreReviewItem>(`/api/v1/stores/${storeId}/reviews/me`, payload);
}

export function deleteMyStoreReview(storeId: string): Promise<void> {
  return httpClient.delete<void>(`/api/v1/stores/${storeId}/reviews/me`);
}
