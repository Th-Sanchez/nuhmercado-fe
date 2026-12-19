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
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export function fetchStores(query?: string): Promise<Store[]> {
  const params = new URLSearchParams();
  if (query && query.trim().length > 0) {
    params.set('q', query.trim());
  }
  const suffix = params.toString();
  return httpClient.get<Store[]>(`/api/v1/stores${suffix ? `?${suffix}` : ''}`);
}
