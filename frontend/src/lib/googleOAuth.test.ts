import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  GOOGLE_OAUTH_STORAGE_KEY,
  NATIVE_OAUTH_SCHEME,
  buildGoogleRedirectUrl,
  buildNativeCallbackDeepLink,
  consumeGoogleOAuthSession,
  isNativeOAuthState,
} from '@/lib/googleOAuth';

function makeMemoryStorage(): Storage {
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

describe('googleOAuth native & web helpers', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: makeMemoryStorage(),
      configurable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: makeMemoryStorage(),
      configurable: true,
    });
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('detects native OAuth state prefix accurately', () => {
    expect(isNativeOAuthState('native.abc123')).toBe(true);
    expect(isNativeOAuthState('abc123')).toBe(false);
    expect(isNativeOAuthState(null)).toBe(false);
  });

  it('builds the custom-scheme deep link preserving query parameters', () => {
    expect(buildNativeCallbackDeepLink('?code=xyz&state=native.123')).toBe(
      `${NATIVE_OAUTH_SCHEME}://auth/google/callback?code=xyz&state=native.123`,
    );
    expect(buildNativeCallbackDeepLink('code=xyz&state=native.123')).toBe(
      `${NATIVE_OAUTH_SCHEME}://auth/google/callback?code=xyz&state=native.123`,
    );
    expect(buildNativeCallbackDeepLink('')).toBe(`${NATIVE_OAUTH_SCHEME}://auth/google/callback`);
  });

  it('stores web OAuth sessions in sessionStorage without native prefix', async () => {
    const url = await buildGoogleRedirectUrl({
      clientId: 'client-123',
      redirectUri: 'https://arbitercoffeeshop.com/auth/google/callback',
      nextPath: '/menu',
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://arbitercoffeeshop.com/auth/google/callback');
    expect(isNativeOAuthState(parsed.searchParams.get('state'))).toBe(false);
    expect(sessionStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).not.toBeNull();
    expect(localStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).toBeNull();

    const consumed = consumeGoogleOAuthSession();
    expect(consumed?.state).toBe(parsed.searchParams.get('state'));
    expect(consumed?.nextPath).toBe('/menu');
    expect(sessionStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).toBeNull();
  });

  it('stores native OAuth sessions in localStorage with native prefix', async () => {
    const url = await buildGoogleRedirectUrl({
      clientId: 'client-123',
      redirectUri: 'https://arbitercoffeeshop.com/auth/google/callback',
      nextPath: '/account',
      native: true,
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://arbitercoffeeshop.com/auth/google/callback');
    expect(isNativeOAuthState(parsed.searchParams.get('state'))).toBe(true);
    expect(localStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).not.toBeNull();
    expect(sessionStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).toBeNull();

    const consumed = consumeGoogleOAuthSession();
    expect(consumed?.state).toBe(parsed.searchParams.get('state'));
    expect(consumed?.redirectUri).toBe('https://arbitercoffeeshop.com/auth/google/callback');
    expect(consumed?.nextPath).toBe('/account');
    expect(consumed?.intent).toBe('login');
    expect(localStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY)).toBeNull();
  });

  it('preserves link intent through consumeGoogleOAuthSession', async () => {
    await buildGoogleRedirectUrl({
      clientId: 'client-123',
      redirectUri: 'https://arbitercoffeeshop.com/auth/google/callback',
      nextPath: '/account/profile?tab=security&linked=google',
      intent: 'link',
    });

    const consumed = consumeGoogleOAuthSession();
    expect(consumed?.intent).toBe('link');
    expect(consumed?.nextPath).toBe('/account/profile?tab=security&linked=google');
  });
});
