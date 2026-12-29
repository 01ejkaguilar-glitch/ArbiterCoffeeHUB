import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8001/api/v1').replace(/\/$/, '');

/** Origin of the Laravel app, used to resolve relative image paths like "/storage/x.jpg". */
export const API_ORIGIN = (() => {
  try {
    return new URL(API_URL).origin;
  } catch {
    return '';
  }
})();

export const TOKEN_KEY = 'arbiter.token';
export const IMPERSONATOR_TOKEN_KEY = 'arbiter.impersonator.token';
export const AUTH_EXPIRED_EVENT = 'arbiter:auth-expired';
export const AUTH_REFRESHED_EVENT = 'arbiter:auth-refreshed';

export const api = axios.create({
  baseURL: API_URL,
  headers: { Accept: 'application/json' },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const AUTH_SKIP_REFRESH = [
  '/auth/login',
  '/auth/register',
  '/auth/google',
  '/auth/providers',
  '/auth/verify-2fa',
  '/auth/refresh-token',
  '/auth/forgot-password',
  '/auth/reset-password',
];

let refreshPromise: Promise<string | null> | null = null;

async function silentRefresh(): Promise<string | null> {
  const current = localStorage.getItem(TOKEN_KEY);
  if (!current) return null;

  if (!refreshPromise) {
    refreshPromise = axios
      .post<ApiEnvelope<{ token: string }>>(
        `${API_URL}/auth/refresh-token`,
        {},
        { headers: { Accept: 'application/json', Authorization: `Bearer ${current}` }, timeout: 10000 },
      )
      .then((res) => {
        const nextToken = res.data?.data?.token;
        if (nextToken) {
          localStorage.setItem(TOKEN_KEY, nextToken);
          window.dispatchEvent(new CustomEvent<string>(AUTH_REFRESHED_EVENT, { detail: nextToken }));
          return nextToken;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const url = config?.url ?? '';
    const shouldSkip = AUTH_SKIP_REFRESH.some((path) => url.includes(path));

    if (error.response?.status === 401 && config && !config._retry && !shouldSkip && localStorage.getItem(TOKEN_KEY)) {
      const isImpersonating =
        typeof sessionStorage !== 'undefined' && Boolean(sessionStorage.getItem(IMPERSONATOR_TOKEN_KEY));
      if (isImpersonating) {
        localStorage.removeItem(TOKEN_KEY);
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
        return Promise.reject(error);
      }

      config._retry = true;
      const nextToken = await silentRefresh();
      if (nextToken) {
        config.headers.Authorization = `Bearer ${nextToken}`;
        return api.request(config);
      }
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }

    return Promise.reject(error);
  },
);

/** Laravel envelope: `{ success, message, data }` */
export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

/**
 * Collections come back in a few shapes across controllers:
 * `T[]`, `{ data: T[] }`, `{ data: T[], meta }` or a Laravel paginator.
 * Normalise them into a plain array.
 */
export function toList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === 'object') {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) return inner as T[];
    if (inner && typeof inner === 'object') return toList<T>(inner);
  }
  return [];
}

export async function getData<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const res = await api.get<ApiEnvelope<T>>(url, { params });
  return res.data.data;
}

export async function postData<T>(url: string, body?: unknown): Promise<ApiEnvelope<T>> {
  const res = await api.post<ApiEnvelope<T>>(url, body);
  return res.data;
}

export async function putData<T>(url: string, body?: unknown): Promise<ApiEnvelope<T>> {
  const res = await api.put<ApiEnvelope<T>>(url, body);
  return res.data;
}

export async function patchData<T>(url: string, body?: unknown): Promise<ApiEnvelope<T>> {
  const res = await api.patch<ApiEnvelope<T>>(url, body);
  return res.data;
}

export async function deleteData<T>(url: string): Promise<ApiEnvelope<T>> {
  const res = await api.delete<ApiEnvelope<T>>(url);
  return res.data;
}

/** Extracts Laravel 422 validation errors as `{ field: message }`. */
export function validationErrors(error: unknown): Record<string, string> {
  if (error instanceof AxiosError && error.response?.status === 422) {
    const errors = (error.response.data?.errors ?? {}) as Record<string, string[] | string>;
    return Object.fromEntries(
      Object.entries(errors).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]),
    );
  }
  return {};
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof AxiosError) {
    if (!error.response) return 'You appear to be offline. Please check your connection.';
    if (error.response.status === 429) return 'Too many attempts. Please wait a minute and try again.';
    return (error.response.data?.message as string) || fallback;
  }
  return fallback;
}

/** Resolves API image paths to absolute URLs; returns undefined for empty values. */
export function assetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}
