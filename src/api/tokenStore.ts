type UnauthorizedHandler = () => void | Promise<void>;

let accessToken: string | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Abstração em memória para tokens de sessão.
 * Na PEL-60 será integrada ao expo-secure-store e fluxo de refresh token.
 */
export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function clearTokens(): void {
  accessToken = null;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export async function notifyUnauthorized(): Promise<void> {
  if (unauthorizedHandler) {
    await unauthorizedHandler();
  }
}
