export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/user.birthday.read',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
  'https://www.googleapis.com/auth/user.addresses.read',
].join(' ');

export const GOOGLE_OAUTH_STORAGE_KEY = 'arbiter_google_oauth';
export const NATIVE_OAUTH_SCHEME = 'com.arbitercoffeeshop.app';
export const NATIVE_OAUTH_STATE_PREFIX = 'native.';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const OAUTH_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

export function isNativeOAuthState(state: string | null): boolean {
  return Boolean(state && state.startsWith(NATIVE_OAUTH_STATE_PREFIX));
}

export function buildNativeCallbackDeepLink(search: string): string {
  const qs = search && search !== '?' ? (search.startsWith('?') ? search : `?${search}`) : '';
  return `${NATIVE_OAUTH_SCHEME}://auth/google/callback${qs}`;
}

export interface GoogleOAuthSession {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  nextPath: string | null;
  intent?: 'login' | 'link';
  createdAt: number;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

async function computeCodeChallenge(verifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function buildGoogleRedirectUrl({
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
}): Promise<string> {
  const rawState = generateRandomBase64Url(24);
  const state = native ? `${NATIVE_OAUTH_STATE_PREFIX}${rawState}` : rawState;
  const codeVerifier = generateRandomBase64Url(48);
  const codeChallenge = await computeCodeChallenge(codeVerifier);

  const session: GoogleOAuthSession = {
    state,
    codeVerifier,
    redirectUri,
    nextPath: nextPath || null,
    intent,
    createdAt: Date.now(),
  };

  if (native) {
    // localStorage survives backgrounding while Chrome Custom Tabs / Safari is open.
    localStorage.setItem(GOOGLE_OAUTH_STORAGE_KEY, JSON.stringify(session));
  } else {
    sessionStorage.setItem(GOOGLE_OAUTH_STORAGE_KEY, JSON.stringify(session));
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_OAUTH_SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    include_granted_scopes: 'true',
    prompt: 'select_account',
  });

  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

export function consumeGoogleOAuthSession(): GoogleOAuthSession | null {
  try {
    let raw = sessionStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY);
    if (raw) {
      sessionStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    } else {
      raw = localStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY);
      if (raw) localStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    }
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<GoogleOAuthSession>;
    if (
      typeof parsed.state !== 'string' ||
      typeof parsed.codeVerifier !== 'string' ||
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
      codeVerifier: parsed.codeVerifier,
      redirectUri: parsed.redirectUri,
      nextPath: typeof parsed.nextPath === 'string' ? parsed.nextPath : null,
      intent: parsed.intent === 'link' ? 'link' : 'login',
      createdAt: parsed.createdAt,
    };
  } catch {
    sessionStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    localStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    return null;
  }
}
