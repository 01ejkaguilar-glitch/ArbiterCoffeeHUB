import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  FACEBOOK_OAUTH_STORAGE_KEY,
  buildFacebookNativeCallbackDeepLink,
  buildFacebookRedirectUrl,
  consumeFacebookOAuthSession,
  isNativeFacebookOAuthState,
} from '@/lib/facebookOAuth';
import { NATIVE_OAUTH_SCHEME } from '@/lib/googleOAuth';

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

describe('facebookOAuth helpers', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'sessionStorage', { value: makeMemoryStorage(), configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: makeMemoryStorage(), configurable: true });
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('builds native deep links preserving query string', () => {
    expect(buildFacebookNativeCallbackDeepLink('?code=abc&state=native.123')).toBe(
      `${NATIVE_OAUTH_SCHEME}://auth/facebook/callback?code=abc&state=native.123`,
    );
    expect(buildFacebookNativeCallbackDeepLink('')).toBe(`${NATIVE_OAUTH_SCHEME}://auth/facebook/callback`);
  });

  it('stores link intent in sessionStorage for web flows', () => {
    const url = buildFacebookRedirectUrl({
      clientId: '1212375037993667',
      redirectUri: 'https://arbitercoffeeshop.com/auth/facebook/callback',
      nextPath: '/account/profile?tab=security&linked=facebook',
      intent: 'link',
    });

    const parsed = new URL(url);
    expect(parsed.searchParams.get('client_id')).toBe('1212375037993667');
    expect(isNativeFacebookOAuthState(parsed.searchParams.get('state'))).toBe(false);
    expect(sessionStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY)).not.toBeNull();

    const session = consumeFacebookOAuthSession();
    expect(session?.intent).toBe('link');
    expect(session?.nextPath).toBe('/account/profile?tab=security&linked=facebook');
    expect(sessionStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY)).toBeNull();
  });

  it('stores native sessions in localStorage with native state prefix', () => {
    const url = buildFacebookRedirectUrl({
      clientId: '1212375037993667',
      redirectUri: 'https://arbitercoffeeshop.com/auth/facebook/callback',
      native: true,
    });

    const parsed = new URL(url);
    expect(isNativeFacebookOAuthState(parsed.searchParams.get('state'))).toBe(true);
    expect(localStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY)).not.toBeNull();

    const session = consumeFacebookOAuthSession();
    expect(session?.intent).toBe('login');
    expect(localStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY)).toBeNull();
  });
});
