import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { getData } from '@/lib/api';

interface AuthProvidersResponse {
  google?: {
    enabled: boolean;
    client_id: string | null;
  };
}

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'redirect';
    auto_select?: boolean;
    use_fedcm_for_button?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      width?: number;
      logo_alignment?: 'left' | 'center';
    },
  ) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let gsiScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SCRIPT_SRC}"]`);
      if (existing) {
        if (window.google?.accounts?.id) {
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

export function GoogleSignInButton({
  mode,
  loading = false,
  onCredential,
  onError,
}: {
  mode: 'login' | 'register';
  loading?: boolean;
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [scriptError, setScriptError] = useState(false);

  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;

  const { data: providers } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => getData<AuthProvidersResponse>('/auth/providers'),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
  const apiClientId = providers?.google?.enabled ? (providers.google.client_id?.trim() || '') : '';
  const clientId = apiClientId || envClientId;

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    setScriptError(false);

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return;
        const container = containerRef.current;
        const googleId = window.google?.accounts?.id;
        if (!container || !googleId) return;

        googleId.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          use_fedcm_for_button: true,
          callback: (response) => {
            if (response.credential) {
              onCredentialRef.current(response.credential);
            } else {
              onErrorRef.current?.('Google Sign-In did not return a credential.');
            }
          },
        });

        container.innerHTML = '';
        const measuredWidth = Math.round(container.parentElement?.clientWidth || 320);
        const buttonWidth = Math.max(220, Math.min(400, measuredWidth));

        googleId.renderButton(container, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'register' ? 'signup_with' : 'signin_with',
          width: buttonWidth,
          logo_alignment: 'left',
        });
      })
      .catch(() => {
        if (!cancelled) {
          setScriptError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode]);

  if (!clientId || scriptError) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-ink-100" />
        <span className="absolute bg-white px-3 text-xs font-medium text-ink-500">or continue with</span>
      </div>

      <div className="relative flex min-h-11 w-full items-center justify-center">
        <div
          ref={containerRef}
          className={loading ? 'pointer-events-none opacity-50' : 'flex w-full justify-center'}
        />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-5 animate-spin text-brand-green-dark" aria-label="Signing in with Google" />
          </div>
        )}
      </div>
    </div>
  );
}
