import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { getData } from '@/lib/api';
import { GOOGLE_OAUTH_SCOPES, buildGoogleRedirectUrl } from '@/lib/googleOAuth';
import { isNativeApp } from '@/lib/nativeApp';

interface AuthProvidersResponse {
  google?: {
    enabled: boolean;
    client_id: string | null;
    mode?: 'redirect' | 'popup';
    redirect_uri?: string | null;
  };
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClientError {
  type?: 'popup_closed' | 'popup_failed_to_open' | 'unknown' | string;
  message?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    include_granted_scopes?: boolean;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: GoogleTokenClientError) => void;
  }) => GoogleTokenClient;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOAuth2;
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.oauth2) return Promise.resolve();

  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SCRIPT_SRC}"]`);
      if (existing) {
        if (window.google?.accounts?.oauth2) {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => {
          gsiScriptPromise = null;
          reject(new Error('Failed to load Google Sign-In script.'));
        }, { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gsiScriptPromise = null;
        reject(new Error('Failed to load Google Sign-In script.'));
      };
      document.head.appendChild(script);
    });
  }

  return gsiScriptPromise;
}

function GoogleMark() {
  return (
    <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  mode,
  loading = false,
  nextPath = null,
  onAuth,
  onError,
}: {
  mode: 'login' | 'register';
  loading?: boolean;
  nextPath?: string | null;
  onAuth: (payload: { credential?: string; access_token?: string }) => void;
  onError?: (message: string) => void;
}) {
  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const onAuthRef = useRef(onAuth);
  const onErrorRef = useRef(onError);
  const [scriptReady, setScriptReady] = useState(false);
  const [scriptError, setScriptError] = useState(false);
  const [popupOpen, setPopupOpen] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  onAuthRef.current = onAuth;
  onErrorRef.current = onError;

  const { data: providers, isFetched } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => getData<AuthProvidersResponse>('/auth/providers'),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const native = isNativeApp();
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
  const apiClientId = providers?.google?.enabled ? (providers.google.client_id?.trim() || '') : '';
  const clientId = apiClientId || envClientId;
  const authMode: 'redirect' | 'popup' =
    native || providers?.google?.mode === 'redirect' ? 'redirect' : 'popup';

  // Only load Google Identity Services popup script when falling back to popup mode.
  // In redirect mode we navigate straight to Google's OAuth endpoint (zero COOP warnings).
  useEffect(() => {
    if (!clientId || !isFetched || authMode === 'redirect') return;
    let cancelled = false;
    setScriptError(false);
    setScriptReady(false);
    tokenClientRef.current = null;

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return;
        const oauth2 = window.google?.accounts?.oauth2;
        if (!oauth2) {
          setScriptError(true);
          return;
        }

        tokenClientRef.current = oauth2.initTokenClient({
          client_id: clientId,
          scope: GOOGLE_OAUTH_SCOPES,
          include_granted_scopes: true,
          callback: (response) => {
            setPopupOpen(false);
            if (response.access_token) {
              onAuthRef.current({ access_token: response.access_token });
              return;
            }
            if (response.error === 'access_denied') {
              onErrorRef.current?.('Google Sign-In was cancelled.');
              return;
            }
            onErrorRef.current?.(response.error_description || 'Google Sign-In failed. Please try again.');
          },
          error_callback: (error) => {
            setPopupOpen(false);
            if (error?.type === 'popup_closed') {
              return;
            }
            if (error?.type === 'popup_failed_to_open') {
              onErrorRef.current?.('Popup was blocked by your browser. Please allow popups and try again.');
              return;
            }
            onErrorRef.current?.(error?.message || 'Google Sign-In failed. Please try again.');
          },
        });
        setScriptReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setScriptError(true);
        }
      });

    return () => {
      cancelled = true;
      tokenClientRef.current = null;
    };
  }, [clientId, isFetched, authMode]);

  // Google's popup sets a strict COOP header, so GIS cannot detect `popup.closed`
  // and `error_callback({ type: 'popup_closed' })` may never fire. When focus returns
  // to our window without a token callback, reset the spinner so the button is usable.
  useEffect(() => {
    if (!popupOpen) return;
    let timer: number | undefined;
    const onFocus = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setPopupOpen(false), 1500);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearTimeout(timer);
    };
  }, [popupOpen]);

  if (!clientId || (authMode === 'popup' && scriptError)) {
    return null;
  }

  const ready = authMode === 'redirect' ? isFetched : scriptReady;
  const busy = loading || popupOpen || redirecting;

  const handleClick = async () => {
    if (busy || !ready) return;

    if (authMode === 'redirect') {
      setRedirecting(true);
      try {
        if (native) {
          const redirectUri =
            providers?.google?.redirect_uri?.trim() ||
            'https://arbitercoffeeshop.com/auth/google/callback';
          const url = await buildGoogleRedirectUrl({ clientId, redirectUri, nextPath, native: true });
          const handle = await Browser.addListener('browserFinished', () => {
            setRedirecting(false);
            void handle.remove();
          });
          await Browser.open({ url, presentationStyle: 'popover' });
          return;
        }
        const redirectUri = `${window.location.origin}/auth/google/callback`;
        const url = await buildGoogleRedirectUrl({ clientId, redirectUri, nextPath });
        window.location.assign(url);
      } catch {
        setRedirecting(false);
        onErrorRef.current?.('Unable to start Google Sign-In. Please try again.');
      }
      return;
    }

    if (!tokenClientRef.current) return;
    setPopupOpen(true);
    try {
      tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
    } catch {
      setPopupOpen(false);
      onErrorRef.current?.('Unable to open Google Sign-In. Please try again.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-ink-100" />
        <span className="absolute bg-white px-3 text-xs font-medium text-ink-500">or continue with</span>
      </div>

      <button
        type="button"
        onClick={() => {
          void handleClick();
        }}
        disabled={!ready || busy}
        className="flex min-h-11 w-full items-center justify-center gap-3 rounded-full border border-ink-200 bg-white px-5 text-sm font-semibold text-ink-800 shadow-sm transition-colors hover:border-ink-300 hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-5 animate-spin text-brand-green-dark" aria-label="Signing in with Google" />
        ) : (
          <GoogleMark />
        )}
        <span>{mode === 'register' ? 'Sign up with Google' : 'Sign in with Google'}</span>
      </button>
    </div>
  );
}
