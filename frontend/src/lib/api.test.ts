import { afterEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import {
  API_ORIGIN,
  AUTH_EXPIRED_EVENT,
  IMPERSONATOR_TOKEN_KEY,
  TOKEN_KEY,
  api,
  assetUrl,
  errorMessage,
  toList,
  validationErrors,
} from './api';

function makeStorageMock(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function makeAxiosError(
  status: number | undefined,
  data?: unknown,
  url = '/customer/profile',
): AxiosError {
  const config: InternalAxiosRequestConfig = {
    url,
    headers: new AxiosHeaders(),
  };
  return new AxiosError(
    'Request failed',
    status ? 'ERR_BAD_REQUEST' : 'ERR_NETWORK',
    config,
    undefined,
    status !== undefined
      ? {
          status,
          statusText: 'Error',
          data: data ?? {},
          headers: new AxiosHeaders(),
          config,
        }
      : undefined,
  );
}

describe('api helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes collection shapes in toList()', () => {
    expect(toList([1, 2, 3])).toEqual([1, 2, 3]);
    expect(toList({ data: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(toList({ data: { data: [{ id: 1 }], total: 1 } })).toEqual([{ id: 1 }]);
    expect(toList({ invalid: true })).toEqual([]);
    expect(toList(null)).toEqual([]);
    expect(toList(undefined)).toEqual([]);
  });

  it('resolves relative and absolute asset URLs in assetUrl()', () => {
    expect(assetUrl(null)).toBeUndefined();
    expect(assetUrl(undefined)).toBeUndefined();
    expect(assetUrl('')).toBeUndefined();
    expect(assetUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(assetUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc');
    expect(assetUrl('blob:https://arbitercoffeeshop.com/123')).toBe('blob:https://arbitercoffeeshop.com/123');
    expect(assetUrl('/storage/latte.jpg')).toBe(`${API_ORIGIN}/storage/latte.jpg`);
    expect(assetUrl('storage/latte.jpg')).toBe(`${API_ORIGIN}/storage/latte.jpg`);
  });

  it('extracts 422 field validation errors and ignores non-422 errors', () => {
    const err422 = makeAxiosError(422, {
      errors: {
        email: ['Email is invalid.', 'Another error.'],
        name: 'Name is required.',
      },
    });
    expect(validationErrors(err422)).toEqual({
      email: 'Email is invalid.',
      name: 'Name is required.',
    });

    expect(validationErrors(makeAxiosError(500, { errors: { a: ['ignored'] } }))).toEqual({});
    expect(validationErrors(new Error('plain'))).toEqual({});
  });

  it('maps offline, 429, API message, and fallback in errorMessage()', () => {
    expect(errorMessage(makeAxiosError(undefined))).toMatch(/offline/i);
    expect(errorMessage(makeAxiosError(429))).toMatch(/too many attempts/i);
    expect(errorMessage(makeAxiosError(400, { message: 'Custom server error' }))).toBe('Custom server error');
    expect(errorMessage(new Error('boom'), 'Fallback copy')).toBe('Fallback copy');
  });

  it('does not refresh token on 401 when impersonating and dispatches auth-expired', async () => {
    const localStorageMock = makeStorageMock();
    const sessionStorageMock = makeStorageMock();
    const dispatched: string[] = [];

    localStorageMock.setItem(TOKEN_KEY, 'imp-token-123');
    sessionStorageMock.setItem(IMPERSONATOR_TOKEN_KEY, 'admin-token-456');

    vi.stubGlobal('localStorage', localStorageMock);
    vi.stubGlobal('sessionStorage', sessionStorageMock);
    vi.stubGlobal('window', {
      dispatchEvent: (event: Event) => {
        dispatched.push(event.type);
        return true;
      },
    });
    if (typeof globalThis.Event === 'undefined') {
      vi.stubGlobal('Event', class { type: string; constructor(type: string) { this.type = type; } });
    }

    const requestSpy = vi.spyOn(api, 'request');
    const handlers = (
      api.interceptors.response as unknown as {
        handlers: Array<{ rejected?: (error: unknown) => Promise<unknown> }>;
      }
    ).handlers;
    const rejectedHandler = handlers.find((h) => typeof h?.rejected === 'function')?.rejected;
    expect(rejectedHandler).toBeDefined();

    await expect(rejectedHandler!(makeAxiosError(401, { message: 'Unauthenticated.' }))).rejects.toBeInstanceOf(
      AxiosError,
    );

    expect(localStorageMock.getItem(TOKEN_KEY)).toBeNull();
    expect(dispatched).toContain(AUTH_EXPIRED_EVENT);
    expect(requestSpy).not.toHaveBeenCalled();

    requestSpy.mockRestore();
  });
});
