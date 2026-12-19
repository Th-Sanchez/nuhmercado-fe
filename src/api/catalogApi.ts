import { httpClient } from './httpClient';

export type BaseUnit = 'KG' | 'L' | 'UN';

export interface CanonicalProduct {
  id: string;
  name: string;
  category: string;
  baseUnit: BaseUnit;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariant {
  id: string;
  canonicalProductId: string;
  baseUnit: BaseUnit;
  brand: string;
  variantName: string;
  packageQuantity: number;
  packageUnit: string;
  baseQuantity: number;
  ean: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CanonicalProductDetail {
  id: string;
  name: string;
  category: string;
  baseUnit: BaseUnit;
  availableBrands: string[];
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateCanonicalProductPayload {
  name: string;
  category: string;
  baseUnit: BaseUnit;
}

export function searchCatalogProducts(query?: string, limit = 20): Promise<CanonicalProduct[]> {
  const params = new URLSearchParams();
  if (query && query.trim().length > 0) {
    params.set('q', query.trim());
  }
  params.set('limit', String(limit));
  return httpClient.get<CanonicalProduct[]>(`/api/v1/catalog/products?${params.toString()}`);
}

export function getCatalogProductDetail(id: string): Promise<CanonicalProductDetail> {
  return httpClient.get<CanonicalProductDetail>(`/api/v1/catalog/products/${id}`);
}

export function createCatalogProduct(payload: CreateCanonicalProductPayload): Promise<CanonicalProduct> {
  return httpClient.post<CanonicalProduct>('/api/v1/catalog/products', payload);
}

export function searchCatalogVariants(query?: string, limit = 20): Promise<ProductVariant[]> {
  const params = new URLSearchParams();
  if (query && query.trim().length > 0) {
    params.set('q', query.trim());
  }
  params.set('limit', String(limit));
  return httpClient.get<ProductVariant[]>(`/api/v1/catalog/variants?${params.toString()}`);
}
