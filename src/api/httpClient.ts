import { env } from '../config/env';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifyUnauthorized,
  setTokens,
} from './tokenStore';

export interface FieldValidationError {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  timestamp?: string;
  status?: number;
  error?: string;
  message?: string;
  path?: string;
  fieldErrors?: FieldValidationError[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly error: string;
  readonly path?: string;
  readonly fieldErrors: FieldValidationError[];

  constructor(
    status: number,
    message: string,
    options?: {
      error?: string;
      path?: string;
      fieldErrors?: FieldValidationError[];
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.error = options?.error ?? 'HTTP Error';
    this.path = options?.path;
    this.fieldErrors = options?.fieldErrors ?? [];
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body' | 'method'> {
  timeoutMs?: number;
  skipAuth?: boolean;
}

interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
}

const DEFAULT_TIMEOUT_MS = 10_000;

let inFlightRefresh: Promise<boolean> | null = null;

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      const payload = (await response.json()) as ApiErrorPayload;
      return new ApiError(
        payload.status ?? response.status,
        payload.message ?? `Falha na requisição (HTTP ${response.status}).`,
        {
          error: payload.error ?? response.statusText,
          path: payload.path,
          fieldErrors: payload.fieldErrors,
        }
      );
    } catch {
      // Fallback para erro genérico abaixo caso o JSON seja inválido.
    }
  }

  return new ApiError(response.status, `Falha na requisição (HTTP ${response.status}).`, {
    error: response.statusText || 'HTTP Error',
  });
}

async function performRefresh(): Promise<boolean> {
  const currentRefreshToken = getRefreshToken();
  if (!currentRefreshToken) {
    return false;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(`${env.apiBaseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refreshToken: currentRefreshToken }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    const data = (await response.json()) as RefreshResponse;
    if (!data.accessToken || !data.refreshToken) {
      return false;
    }

    await setTokens({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

function tryRefreshTokens(): Promise<boolean> {
  if (!inFlightRefresh) {
    inFlightRefresh = performRefresh().finally(() => {
      inFlightRefresh = null;
    });
  }
  return inFlightRefresh;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  options: RequestOptions = {},
  hasRetried = false
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, skipAuth = false, headers: customHeaders, ...rest } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const headers = new Headers(customHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${env.apiBaseUrl}${normalizedPath}`;

  try {
    const response = await fetch(url, {
      ...rest,
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 401 && !skipAuth) {
      if (!hasRetried) {
        const refreshed = await tryRefreshTokens();
        if (refreshed) {
          return request<T>(method, path, body, options, true);
        }
      }
      await clearTokens();
      await notifyUnauthorized();
      throw await parseErrorResponse(response);
    }

    if (!response.ok) {
      throw await parseErrorResponse(response);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }

    return JSON.parse(text) as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(408, 'Tempo limite da requisição excedido.', { error: 'Request Timeout' });
    }
    throw new ApiError(0, 'Não foi possível conectar à API.', { error: 'Network Error' });
  } finally {
    clearTimeout(timeoutId);
  }
}

export const httpClient = {
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('POST', path, body, options),
  postFormData: <T>(path: string, formData: FormData, options?: RequestOptions) =>
    request<T>('POST', path, formData, { timeoutMs: 30_000, ...options }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PUT', path, body, options),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PATCH', path, body, options),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, undefined, options),
};
