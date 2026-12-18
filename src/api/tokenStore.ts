export interface TokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

type UnauthorizedHandler = () => void | Promise<void>;

const ACCESS_TOKEN_KEY = 'nuhmercado.access_token';
const REFRESH_TOKEN_KEY = 'nuhmercado.refresh_token';

let storage: TokenStorage | null = null;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function configureTokenStorage(customStorage: TokenStorage | null): void {
  storage = customStorage;
}

export async function hydrateTokens(): Promise<TokenPair | null> {
  if (!storage) {
    if (accessToken && refreshToken) {
      return { accessToken, refreshToken };
    }
    return null;
  }

  const [storedAccess, storedRefresh] = await Promise.all([
    storage.getItem(ACCESS_TOKEN_KEY),
    storage.getItem(REFRESH_TOKEN_KEY),
  ]);

  accessToken = storedAccess;
  refreshToken = storedRefresh;

  if (storedAccess || storedRefresh) {
    return {
      accessToken: storedAccess ?? '',
      refreshToken: storedRefresh ?? '',
    };
  }
  return null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export async function setTokens(tokens: TokenPair): Promise<void> {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;

  if (storage) {
    await Promise.all([
      storage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken),
      storage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken),
    ]);
  }
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;

  if (storage) {
    await Promise.all([
      storage.deleteItem(ACCESS_TOKEN_KEY),
      storage.deleteItem(REFRESH_TOKEN_KEY),
    ]);
  }
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export async function notifyUnauthorized(): Promise<void> {
  if (unauthorizedHandler) {
    await unauthorizedHandler();
  }
}
