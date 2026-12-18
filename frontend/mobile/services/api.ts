import {
  clearTokens,
  getTokens,
  saveTokens,
} from './token.service';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL belum dikonfigurasi.');
}

const DEFAULT_TIMEOUT_MS = 15000;

type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

type ApiOptions = {
  method?: HttpMethod;
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
};

type RefreshApiResponse = {
  success: boolean;
  data: {
    session: {
      access_token: string;
      refresh_token: string;
      expires_at: number;
    };
  };
};

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<string | null> | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

function notifySessionExpired() {
  sessionExpiredHandler?.();
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    token,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  const requestHeaders: Record<string, string> = {
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers,
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;

  try {
    response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: requestHeaders,
      signal: controller.signal,
      ...(body !== undefined
        ? {
            body: isFormData
              ? (body as FormData)
              : JSON.stringify(body),
          }
        : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(
        'Koneksi ke server habis waktu. Silakan coba lagi.',
        408,
        'REQUEST_TIMEOUT',
      );
    }

    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const rawText = await response.text();
  let data: Record<string, unknown> | null = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      if (!response.ok) {
        throw new ApiError(
          'Terjadi kesalahan pada server.',
          response.status,
          'INVALID_RESPONSE',
        );
      }
      throw new ApiError(
        'Format respons server tidak valid.',
        response.status,
        'INVALID_JSON',
      );
    }
  }

  if (!response.ok) {
    const rawError = data?.error;

    const errorMessage =
      typeof rawError === 'string'
        ? rawError
        : typeof rawError === 'object' &&
            rawError !== null &&
            'message' in rawError &&
            typeof (rawError as { message?: unknown }).message === 'string'
          ? (rawError as { message: string }).message
          : 'Terjadi kesalahan pada server.';

    const errorCode =
      typeof rawError === 'object' &&
      rawError !== null &&
      'code' in rawError &&
      typeof (rawError as { code?: unknown }).code === 'string'
        ? (rawError as { code: string }).code
        : undefined;

    const errorDetails =
      typeof rawError === 'object' &&
      rawError !== null &&
      'details' in rawError
        ? (rawError as { details?: unknown }).details
        : data?.details;

    throw new ApiError(
      errorMessage,
      response.status,
      errorCode,
      errorDetails,
    );
  }

  return data as T;
}

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const { refreshToken } = await getTokens();

      if (!refreshToken) {
        await clearTokens();
        notifySessionExpired();
        return null;
      }

      const refreshed = await apiRequest<RefreshApiResponse>('/auth/refresh', {
        method: 'POST',
        body: { refresh_token: refreshToken },
      });

      const nextAccessToken = refreshed.data?.session?.access_token;
      const nextRefreshToken = refreshed.data?.session?.refresh_token;

      if (!nextAccessToken || !nextRefreshToken) {
        await clearTokens();
        notifySessionExpired();
        return null;
      }

      await saveTokens(nextAccessToken, nextRefreshToken);
      return nextAccessToken;
    } catch {
      await clearTokens();
      notifySessionExpired();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Sends a request with stored Bearer token.
 * Automatically refreshes the session once on HTTP 401 and retries.
 */
export async function authenticatedRequest<T>(
  endpoint: string,
  options: Omit<ApiOptions, 'token'> = {},
): Promise<T> {
  const { accessToken } = await getTokens();

  if (!accessToken) {
    notifySessionExpired();
    throw new ApiError(
      'Sesi kamu telah berakhir. Silakan login kembali.',
      401,
      'UNAUTHORIZED',
    );
  }

  try {
    return await apiRequest<T>(endpoint, {
      ...options,
      token: accessToken,
    });
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }

    const newAccessToken = await refreshAccessTokenSingleFlight();

    if (!newAccessToken) {
      throw new ApiError(
        'Sesi kamu telah berakhir. Silakan login kembali.',
        401,
        'UNAUTHORIZED',
      );
    }

    try {
      return await apiRequest<T>(endpoint, {
        ...options,
        token: newAccessToken,
      });
    } catch (retryError) {
      if (retryError instanceof ApiError && retryError.status === 401) {
        await clearTokens();
        notifySessionExpired();
      }
      throw retryError;
    }
  }
}
