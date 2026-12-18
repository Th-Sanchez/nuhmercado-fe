import type { UserProfile } from './authApi';
import { httpClient } from './httpClient';

export interface UpdateUserProfilePayload {
  name?: string;
  defaultLatitude?: number;
  defaultLongitude?: number;
  costPerKm?: number;
  timePenaltyPerMin?: number;
  maxRadiusKm?: number;
  minSplitSavings?: number;
}

export function fetchMyProfile(): Promise<UserProfile> {
  return httpClient.get<UserProfile>('/api/v1/users/me');
}

export function updateMyProfile(payload: UpdateUserProfilePayload): Promise<UserProfile> {
  return httpClient.patch<UserProfile>('/api/v1/users/me', payload);
}
