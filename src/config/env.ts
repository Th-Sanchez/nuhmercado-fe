const rawApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

export const env = {
  apiBaseUrl: normalizeBaseUrl(rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : 'http://localhost:8080'),
} as const;
