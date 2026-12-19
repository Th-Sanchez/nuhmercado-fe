import { httpClient } from './httpClient';

export type ReceiptSourceType = 'QR_AND_PHOTO' | 'PHOTO_ONLY';
export type ReceiptStatus = 'PROCESSING' | 'PENDING_REVIEW' | 'CONFIRMED' | 'FAILED';

export interface ReceiptItem {
  id: string;
  lineNumber: number;
  rawCode: string | null;
  rawDescription: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  discount: number;
  totalPrice: number;
  productVariantId: string | null;
  productVariantName: string | null;
  productVariantBrand: string | null;
  canonicalProductId: string | null;
  canonicalProductName: string | null;
  matchedByAlias: boolean;
}

export interface ReceiptDetail {
  id: string;
  storeId: string | null;
  storeName: string | null;
  storeCnpj: string | null;
  accessKey: string | null;
  purchasedAt: string | null;
  totalAmount: number | null;
  sourceType: ReceiptSourceType;
  status: ReceiptStatus;
  failureReason: string | null;
  items: ReceiptItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ConfirmReceiptItemPayload {
  rawCode?: string | null;
  rawDescription: string;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  discount?: number;
  totalPrice: number;
  productVariantId?: string | null;
}

export interface ConfirmReceiptPayload {
  storeId: string;
  purchasedAt?: string | null;
  totalAmount?: number;
  shoppingListId?: string;
  autoCheckList: boolean;
  items: ConfirmReceiptItemPayload[];
}

export interface AutoCheckedItem {
  shoppingListItemId: string;
  canonicalProductName: string;
  matchedVariantName: string;
  matchType: string;
  differentBrandWarning: boolean;
}

export interface ConfirmReceiptResponse {
  receipt: ReceiptDetail;
  priceObservationsCreated: number;
  aliasesLearned: number;
  checkedShoppingListId: string | null;
  autoCheckedItems: AutoCheckedItem[];
}

export interface UndoListCheckPayload {
  shoppingListId: string;
  itemIds: string[];
}

export interface UndoListCheckResponse {
  revertedCount: number;
  revertedItemIds: string[];
}

export interface ScanReceiptInput {
  imageUri: string;
  mimeType?: string;
  fileName?: string;
  qrCodeRaw?: string | null;
  storeId?: string | null;
}

export function scanReceipt(input: ScanReceiptInput): Promise<ReceiptDetail> {
  const formData = new FormData();
  formData.append('image', {
    uri: input.imageUri,
    type: input.mimeType ?? 'image/jpeg',
    name: input.fileName ?? 'receipt.jpg',
  } as unknown as Blob);

  if (input.qrCodeRaw && input.qrCodeRaw.trim().length > 0) {
    formData.append('qrCodeRaw', input.qrCodeRaw.trim());
  }
  if (input.storeId) {
    formData.append('storeId', input.storeId);
  }

  return httpClient.postFormData<ReceiptDetail>('/api/v1/receipts/scan', formData);
}

export function confirmReceipt(
  receiptId: string,
  payload: ConfirmReceiptPayload
): Promise<ConfirmReceiptResponse> {
  return httpClient.post<ConfirmReceiptResponse>(`/api/v1/receipts/${receiptId}/confirm`, payload);
}

export function undoReceiptListCheck(
  receiptId: string,
  payload: UndoListCheckPayload
): Promise<UndoListCheckResponse> {
  return httpClient.post<UndoListCheckResponse>(`/api/v1/receipts/${receiptId}/undo-list-check`, payload);
}
