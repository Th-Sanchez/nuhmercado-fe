import type { BaseUnit } from './catalogApi';
import { httpClient } from './httpClient';

export type ShoppingListStatus = 'ACTIVE' | 'ARCHIVED';
export type PreferenceMode = 'CHEAPEST' | 'SPECIFIC_BRANDS' | 'SPECIFIC_VARIANT';
export type ShoppingListItemStatus = 'PENDING' | 'BOUGHT';

export interface ShoppingListSummary {
  id: string;
  name: string;
  status: ShoppingListStatus;
  pendingItemsCount: number;
  boughtItemsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingListItem {
  id: string;
  shoppingListId: string;
  canonicalProductId: string;
  canonicalProductName: string;
  category: string;
  baseUnit: BaseUnit;
  desiredQuantity: number;
  desiredUnit: string;
  preferenceMode: PreferenceMode;
  preferredBrands: string[];
  preferredVariantId: string | null;
  preferredVariantName: string | null;
  preferredVariantBrand: string | null;
  status: ShoppingListItemStatus;
  boughtAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingListDetail {
  id: string;
  name: string;
  status: ShoppingListStatus;
  items: ShoppingListItem[];
  createdAt: string;
  updatedAt: string;
}

export interface AddShoppingListItemPayload {
  canonicalProductId: string;
  desiredQuantity: number;
  desiredUnit: string;
  preferenceMode: PreferenceMode;
  preferredBrands?: string[];
  preferredVariantId?: string;
}

export interface UpdateShoppingListItemPayload {
  desiredQuantity?: number;
  desiredUnit?: string;
  preferenceMode?: PreferenceMode;
  preferredBrands?: string[];
  preferredVariantId?: string;
  status?: ShoppingListItemStatus;
}

export function fetchShoppingLists(status?: ShoppingListStatus): Promise<ShoppingListSummary[]> {
  const query = status ? `?status=${status}` : '';
  return httpClient.get<ShoppingListSummary[]>(`/api/v1/shopping-lists${query}`);
}

export function createShoppingList(name: string): Promise<ShoppingListSummary> {
  return httpClient.post<ShoppingListSummary>('/api/v1/shopping-lists', { name });
}

export function updateShoppingList(
  listId: string,
  payload: { name?: string; status?: ShoppingListStatus }
): Promise<ShoppingListSummary> {
  return httpClient.patch<ShoppingListSummary>(`/api/v1/shopping-lists/${listId}`, payload);
}

export function deleteShoppingList(listId: string): Promise<void> {
  return httpClient.delete<void>(`/api/v1/shopping-lists/${listId}`);
}

export function fetchShoppingListDetail(listId: string): Promise<ShoppingListDetail> {
  return httpClient.get<ShoppingListDetail>(`/api/v1/shopping-lists/${listId}`);
}

export function addShoppingListItem(
  listId: string,
  payload: AddShoppingListItemPayload
): Promise<ShoppingListItem> {
  return httpClient.post<ShoppingListItem>(`/api/v1/shopping-lists/${listId}/items`, payload);
}

export function updateShoppingListItem(
  listId: string,
  itemId: string,
  payload: UpdateShoppingListItemPayload
): Promise<ShoppingListItem> {
  return httpClient.patch<ShoppingListItem>(`/api/v1/shopping-lists/${listId}/items/${itemId}`, payload);
}

export function deleteShoppingListItem(listId: string, itemId: string): Promise<void> {
  return httpClient.delete<void>(`/api/v1/shopping-lists/${listId}/items/${itemId}`);
}
