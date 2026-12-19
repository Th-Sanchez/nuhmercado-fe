import { httpClient } from './httpClient';

export type FlyerImportStatus = 'PENDING_REVIEW' | 'CONFIRMED' | 'FAILED';

export interface FlyerItem {
  id: string;
  lineNumber: number;
  rawDescription: string;
  promoPrice: number;
  productVariantId: string | null;
  productVariantName: string | null;
  canonicalProductName: string | null;
}

export interface FlyerDetail {
  id: string;
  storeId: string;
  storeName: string;
  status: FlyerImportStatus;
  validUntil: string | null;
  items: FlyerItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ScanFlyerPayload {
  imageUri: string;
  mimeType: string;
  fileName: string;
  storeId: string;
  validUntil?: string;
}

export interface ConfirmFlyerItemPayload {
  rawDescription: string;
  promoPrice: number;
  productVariantId: string | null;
}

export interface ConfirmFlyerPayload {
  storeId?: string;
  validUntil?: string | null;
  items: ConfirmFlyerItemPayload[];
}

export interface ConfirmFlyerResponse {
  flyer: FlyerDetail;
  priceObservationsCreated: number;
}

export function scanFlyer(payload: ScanFlyerPayload): Promise<FlyerDetail> {
  const formData = new FormData();
  formData.append('image', {
    uri: payload.imageUri,
    name: payload.fileName,
    type: payload.mimeType,
  } as unknown as Blob);
  formData.append('storeId', payload.storeId);
  if (payload.validUntil) {
    formData.append('validUntil', payload.validUntil);
  }
  return httpClient.postFormData<FlyerDetail>('/api/v1/flyers/scan', formData);
}

export function confirmFlyer(
  flyerId: string,
  payload: ConfirmFlyerPayload
): Promise<ConfirmFlyerResponse> {
  return httpClient.post<ConfirmFlyerResponse>(`/api/v1/flyers/${flyerId}/confirm`, payload);
}
