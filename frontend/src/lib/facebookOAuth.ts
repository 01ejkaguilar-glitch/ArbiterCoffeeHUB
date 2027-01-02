import { NATIVE_OAUTH_SCHEME, NATIVE_OAUTH_STATE_PREFIX } from '@/lib/googleOAuth';

export const FACEBOOK_OAUTH_SCOPES = 'public_profile,email';
export const FACEBOOK_OAUTH_STORAGE_KEY = 'arbiter_facebook_oauth';
const FACEBOOK_AUTH_ENDPOINT = 'https://www.facebook.com/v21.0/dialog/oauth';
const OAUTH_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

export interface FacebookOAuthSession {
  state: string;
  redirectUri: string;
  nextPath: string | null;
  intent: 'login' | 'link';
  createdAt: number;
}

export function isNativeFacebookOAuthState(state: string | null): boolean {
  return Boolean(state && state.startsWith(NATIVE_OAUTH_STATE_PREFIX));
}

export function buildFacebookNativeCallbackDeepLink(search: string): string {
  const qs = search && search !== '?' ? (search.startsWith('?') ? search : `?${search}`) : '';
  return `${NATIVE_OAUTH_SCHEME}://auth/facebook/callback${qs}`;
}

function generateRandomState(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function buildFacebookRedirectUrl({
  clientId,
  redirectUri,
  nextPath = null,
  native = false,
  intent = 'login',
}: {
  clientId: string;
  redirectUri: string;
  nextPath?: string | null;
  native?: boolean;
  intent?: 'login' | 'link';
}): string {
  const rawState = generateRandomState();
  const state = native ? `${NATIVE_OAUTH_STATE_PREFIX}${rawState}` : rawState;

  const session: FacebookOAuthSession = {
    state,
    redirectUri,
    nextPath: nextPath || null,
    intent,
    createdAt: Date.now(),
  };

  if (native) {
    localStorage.setItem(FACEBOOK_OAUTH_STORAGE_KEY, JSON.stringify(session));
  } else {
    sessionStorage.setItem(FACEBOOK_OAUTH_STORAGE_KEY, JSON.stringify(session));
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: FACEBOOK_OAUTH_SCOPES,
    state,
  });

  return `${FACEBOOK_AUTH_ENDPOINT}?${params.toString()}`;
}

export function consumeFacebookOAuthSession(): FacebookOAuthSession | null {
  try {
    let raw = sessionStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY);
    if (raw) {
      sessionStorage.removeItem(FACEBOOK_OAUTH_STORAGE_KEY);
    } else {
      raw = localStorage.getItem(FACEBOOK_OAUTH_STORAGE_KEY);
      if (raw) localStorage.removeItem(FACEBOOK_OAUTH_STORAGE_KEY);
    }
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<FacebookOAuthSession>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.redirectUri !== 'string' ||
      typeof parsed.createdAt !== 'number'
    ) {
      return null;
    }

    if (Date.now() - parsed.createdAt > OAUTH_SESSION_MAX_AGE_MS) {
      return null;
    }

    return {
      state: parsed.state,
      redirectUri: parsed.redirectUri,
      nextPath: typeof parsed.nextPath === 'string' ? parsed.nextPath : null,
      intent: parsed.intent === 'link' ? 'link' : 'login',
      createdAt: parsed.createdAt,
    };
  } catch {
    sessionStorage.removeItem(FACEBOOK_OAUTH_STORAGE_KEY);
    localStorage.removeItem(FACEBOOK_OAUTH_STORAGE_KEY);
    return null;
  }
}
