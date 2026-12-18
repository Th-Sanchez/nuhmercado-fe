import { httpClient } from './httpClient';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  defaultLatitude: number | null;
  defaultLongitude: number | null;
  costPerKm: number;
  timePenaltyPerMin: number;
  maxRadiusKm: number;
  minSplitSavings: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserProfile;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RefreshPayload {
  refreshToken: string;
}

export function registerUser(payload: RegisterPayload): Promise<AuthResponse> {
  return httpClient.post<AuthResponse>('/api/v1/auth/register', payload, { skipAuth: true });
}

export function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  return httpClient.post<AuthResponse>('/api/v1/auth/login', payload, { skipAuth: true });
}

export function refreshSession(refreshToken: string): Promise<AuthResponse> {
  const payload: RefreshPayload = { refreshToken };
  return httpClient.post<AuthResponse>('/api/v1/auth/refresh', payload, { skipAuth: true });
}
