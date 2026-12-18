import { httpClient } from './httpClient';

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
}

export function fetchApiHealth(): Promise<HealthResponse> {
  return httpClient.get<HealthResponse>('/api/v1/health', { skipAuth: true });
}
