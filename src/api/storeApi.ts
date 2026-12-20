import { httpClient } from './httpClient';

export interface Store {
  id: string;
  name: string;
  chainName: string | null;
  cnpj: string | null;
  address: string;
  city: string;
  state: string;
  latitude: number | null;
  longitude: number | null;
  distanceKm?: number | null;
  estimatedTravelMinutes?: number | null;
  averageRating?: number | null;
  ratingsCount?: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FetchStoresParams {
  query?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

export function fetchStores(queryOrParams?: string | FetchStoresParams): Promise<Store[]> {
  const params = new URLSearchParams();
  if (typeof queryOrParams === 'string') {
    if (queryOrParams.trim().length > 0) {
      params.set('q', queryOrParams.trim());
    }
  } else if (queryOrParams) {
    if (queryOrParams.query && queryOrParams.query.trim().length > 0) {
      params.set('q', queryOrParams.query.trim());
    }
    if (queryOrParams.lat !== undefined && queryOrParams.lng !== undefined) {
      params.set('lat', String(queryOrParams.lat));
      params.set('lng', String(queryOrParams.lng));
    }
    if (queryOrParams.radiusKm !== undefined) {
      params.set('radiusKm', String(queryOrParams.radiusKm));
    }
  }
  const suffix = params.toString();
  return httpClient.get<Store[]>(`/api/v1/stores${suffix ? `?${suffix}` : ''}`);
}
