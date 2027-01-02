import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { getData } from '@/lib/api';
import { buildFacebookRedirectUrl } from '@/lib/facebookOAuth';
import { isNativeApp } from '@/lib/nativeApp';
import type { AuthProvidersResponse } from '@/types/api';

function FacebookMark() {
  return (
    <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
      />
    </svg>
  );
}

export function FacebookSignInButton({
  mode,
  loading = false,
  nextPath = null,
  showDivider = false,
  onError,
}: {
  mode: 'login' | 'register';
  loading?: boolean;
  nextPath?: string | null;
  showDivider?: boolean;
  onError?: (message: string) => void;
}) {
  const [redirecting, setRedirecting] = useState(false);

  const { data: providers, isFetched } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => getData<AuthProvidersResponse>('/auth/providers'),
    staleTime: 10 * 60_000,
    retry: false,
  });

  const clientId = providers?.facebook?.enabled ? (providers.facebook.client_id?.trim() || '') : '';
  if (!clientId) {
    return null;
  }

  const native = isNativeApp();
  const busy = loading || redirecting;

  const handleClick = async () => {
    if (busy || !isFetched) return;
    setRedirecting(true);
    try {
      if (native) {
        const redirectUri =
          providers?.facebook?.redirect_uri?.trim() ||
          'https://arbitercoffeeshop.com/auth/facebook/callback';
        const url = buildFacebookRedirectUrl({ clientId, redirectUri, nextPath, native: true, intent: 'login' });
        const handle = await Browser.addListener('browserFinished', () => {
          setRedirecting(false);
          void handle.remove();
        });
        await Browser.open({ url, presentationStyle: 'popover' });
        return;
      }

      const redirectUri = `${window.location.origin}/auth/facebook/callback`;
      const url = buildFacebookRedirectUrl({ clientId, redirectUri, nextPath, intent: 'login' });
      window.location.assign(url);
    } catch {
      setRedirecting(false);
      onError?.('Unable to start Facebook Sign-In. Please try again.');
    }
  };

  return (
    <div className="space-y-4">
      {showDivider && (
        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-ink-100" />
          <span className="absolute bg-white px-3 text-xs font-medium text-ink-500">or continue with</span>
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          void handleClick();
        }}
        disabled={!isFetched || busy}
        className="flex min-h-11 w-full items-center justify-center gap-3 rounded-full border border-ink-200 bg-white px-5 text-sm font-semibold text-ink-800 shadow-sm transition-colors hover:border-[#1877F2]/40 hover:bg-[#1877F2]/5 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-5 animate-spin text-[#1877F2]" aria-label="Signing in with Facebook" />
        ) : (
          <FacebookMark />
        )}
        <span>{mode === 'register' ? 'Sign up with Facebook' : 'Continue with Facebook'}</span>
      </button>
    </div>
  );
}
