export const GOOGLE_OAUTH_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/user.birthday.read',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
  'https://www.googleapis.com/auth/user.addresses.read',
].join(' ');

export const GOOGLE_OAUTH_STORAGE_KEY = 'arbiter_google_oauth';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const OAUTH_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

export interface GoogleOAuthSession {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  nextPath: string | null;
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
}: {
  clientId: string;
  redirectUri: string;
  nextPath?: string | null;
}): Promise<string> {
  const state = generateRandomBase64Url(24);
  const codeVerifier = generateRandomBase64Url(48);
  const codeChallenge = await computeCodeChallenge(codeVerifier);

  const session: GoogleOAuthSession = {
    state,
    codeVerifier,
    redirectUri,
    nextPath: nextPath || null,
    createdAt: Date.now(),
  };

  sessionStorage.setItem(GOOGLE_OAUTH_STORAGE_KEY, JSON.stringify(session));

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
    const raw = sessionStorage.getItem(GOOGLE_OAUTH_STORAGE_KEY);
    sessionStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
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
      createdAt: parsed.createdAt,
    };
  } catch {
    sessionStorage.removeItem(GOOGLE_OAUTH_STORAGE_KEY);
    return null;
  }
}
