import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Browser } from '@capacitor/browser';
import { CheckCircle2, Link2, Loader2, Unlink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAuth } from '@/context/AuthContext';
import { deleteData, errorMessage, getData, postData } from '@/lib/api';
import { buildFacebookRedirectUrl } from '@/lib/facebookOAuth';
import { GOOGLE_OAUTH_SCOPES, buildGoogleRedirectUrl } from '@/lib/googleOAuth';
import { isNativeApp } from '@/lib/nativeApp';
import type { AuthProvidersResponse, LinkedAccountsStatus } from '@/types/api';

function GoogleMark() {
  return (
    <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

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

export function LinkedAccountsCard({
  onStatusChange,
}: {
  onStatusChange?: (status: LinkedAccountsStatus) => void;
}) {
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [linkingProvider, setLinkingProvider] = useState<'google' | 'facebook' | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<'google' | 'facebook' | null>(null);
  const [unlinking, setUnlinking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const { data: linked, isLoading } = useQuery({
    queryKey: ['auth', 'linked-accounts'],
    queryFn: () => getData<LinkedAccountsStatus>('/auth/linked-accounts'),
  });

  const { data: providers } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => getData<AuthProvidersResponse>('/auth/providers'),
    staleTime: 10 * 60_000,
    retry: false,
  });

  useEffect(() => {
    if (linked) {
      onStatusChange?.(linked);
    }
  }, [linked, onStatusChange]);

  useEffect(() => {
    const justLinked = searchParams.get('linked');
    if (justLinked === 'google' || justLinked === 'facebook') {
      setMsg(`${justLinked === 'google' ? 'Google' : 'Facebook'} account linked successfully.`);
      const next = new URLSearchParams(searchParams);
      next.delete('linked');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const startGoogleLink = async () => {
    setMsg(null);
    setErr(null);

    const native = isNativeApp();
    const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';
    const clientId = providers?.google?.client_id?.trim() || envClientId;
    if (!clientId) {
      setErr('Google linking is not configured yet.');
      return;
    }

    const redirectMode = native || providers?.google?.mode === 'redirect';
    setLinkingProvider('google');

    if (redirectMode) {
      try {
        if (native) {
          const redirectUri =
            providers?.google?.redirect_uri?.trim() ||
            'https://arbitercoffeeshop.com/auth/google/callback';
          const url = await buildGoogleRedirectUrl({
            clientId,
            redirectUri,
            nextPath: '/account/profile?tab=security&linked=google',
            native: true,
            intent: 'link',
          });
          const handle = await Browser.addListener('browserFinished', () => {
            setLinkingProvider(null);
            void handle.remove();
          });
          await Browser.open({ url, presentationStyle: 'popover' });
          return;
        }
        const redirectUri = `${window.location.origin}/auth/google/callback`;
        const url = await buildGoogleRedirectUrl({
          clientId,
          redirectUri,
          nextPath: '/account/profile?tab=security&linked=google',
          intent: 'link',
        });
        window.location.assign(url);
      } catch {
        setLinkingProvider(null);
        setErr('Unable to start Google account linking.');
      }
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      setLinkingProvider(null);
      setErr('Google Sign-In script is unavailable. Please try again.');
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_OAUTH_SCOPES,
      include_granted_scopes: true,
      callback: (response) => {
        if (!response.access_token) {
          setLinkingProvider(null);
          if (response.error !== 'access_denied') {
            setErr(response.error_description || 'Google account linking failed.');
          }
          return;
        }
        void postData<LinkedAccountsStatus>('/auth/link/google', {
          access_token: response.access_token,
        })
          .then(async (res) => {
            queryClient.setQueryData(['auth', 'linked-accounts'], res.data);
            await refreshUser();
            setMsg('Google account linked successfully.');
          })
          .catch((e) => setErr(errorMessage(e, 'Could not link Google account.')))
          .finally(() => setLinkingProvider(null));
      },
      error_callback: () => setLinkingProvider(null),
    });
    tokenClient.requestAccessToken({ prompt: 'select_account' });
  };

  const startFacebookLink = async () => {
    setMsg(null);
    setErr(null);

    const clientId = providers?.facebook?.client_id?.trim() || '';
    if (!clientId) {
      setErr('Facebook linking is not configured yet.');
      return;
    }

    const native = isNativeApp();
    setLinkingProvider('facebook');
    try {
      if (native) {
        const redirectUri =
          providers?.facebook?.redirect_uri?.trim() ||
          'https://arbitercoffeeshop.com/auth/facebook/callback';
        const url = buildFacebookRedirectUrl({
          clientId,
          redirectUri,
          nextPath: '/account/profile?tab=security&linked=facebook',
          native: true,
          intent: 'link',
        });
        const handle = await Browser.addListener('browserFinished', () => {
          setLinkingProvider(null);
          void handle.remove();
        });
        await Browser.open({ url, presentationStyle: 'popover' });
        return;
      }

      const redirectUri = `${window.location.origin}/auth/facebook/callback`;
      const url = buildFacebookRedirectUrl({
        clientId,
        redirectUri,
        nextPath: '/account/profile?tab=security&linked=facebook',
        intent: 'link',
      });
      window.location.assign(url);
    } catch {
      setLinkingProvider(null);
      setErr('Unable to start Facebook account linking.');
    }
  };

  const confirmUnlink = async () => {
    if (!unlinkTarget) return;
    setMsg(null);
    setErr(null);
    setUnlinking(true);
    try {
      const res = await deleteData<LinkedAccountsStatus>(`/auth/link/${unlinkTarget}`);
      queryClient.setQueryData(['auth', 'linked-accounts'], res.data);
      await refreshUser();
      setMsg(`${unlinkTarget === 'google' ? 'Google' : 'Facebook'} account unlinked.`);
      setUnlinkTarget(null);
    } catch (e) {
      setErr(errorMessage(e, 'Could not unlink account.'));
      setUnlinkTarget(null);
    } finally {
      setUnlinking(false);
    }
  };

  if (isLoading || !linked) {
    return <Skeleton className="h-44 rounded-3xl" />;
  }

  const totalMethods =
    (linked.has_password ? 1 : 0) +
    (linked.google.linked ? 1 : 0) +
    (linked.facebook.linked ? 1 : 0);

  const canUnlinkGoogle = totalMethods > 1;
  const canUnlinkFacebook = totalMethods > 1;

  return (
    <section className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-4 sm:rounded-3xl sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-brand-black sm:text-xl">
          <Link2 className="size-4.5 text-brand-green-dark" aria-hidden />
          Linked Accounts
        </h3>
        <p className="mt-0.5 text-xs text-ink-500 sm:text-sm">
          Connect Google or Facebook for faster one-tap sign-in using your existing Arbiter account (orders, stamps &amp; Arbiter Pass stay together).
        </p>
      </div>

      {msg && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/25 bg-leaf-50 px-3.5 py-2.5 text-xs font-medium text-brand-green-dark sm:text-sm">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden /> {msg}
        </div>
      )}
      {err && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 sm:text-sm">
          {err}
        </div>
      )}

      <div className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-100">
        {/* Google Row */}
        <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-ink-100 bg-white shadow-xs">
              <GoogleMark />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-brand-black">Google</p>
                {linked.google.linked && <Badge tone="green">Connected</Badge>}
              </div>
              <p className="truncate text-xs text-ink-500">
                {linked.google.linked
                  ? linked.google.email || 'Linked for Google Sign-In'
                  : 'Link your Gmail — even if different from your Arbiter email.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {linked.google.linked ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canUnlinkGoogle}
                title={!canUnlinkGoogle ? 'Set an Arbiter password before unlinking your only sign-in method.' : undefined}
                onClick={() => setUnlinkTarget('google')}
              >
                <Unlink className="size-3.5" aria-hidden /> Unlink
              </Button>
            ) : linked.google.enabled ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={linkingProvider !== null}
                onClick={() => void startGoogleLink()}
              >
                {linkingProvider === 'google' ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Link2 className="size-3.5" aria-hidden />
                )}
                Link Google
              </Button>
            ) : (
              <Badge tone="muted">Unavailable</Badge>
            )}
          </div>
        </div>

        {/* Facebook Row */}
        <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-ink-100 bg-white shadow-xs">
              <FacebookMark />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-bold text-brand-black">Facebook</p>
                {linked.facebook.linked ? (
                  <Badge tone="green">Connected</Badge>
                ) : !linked.facebook.enabled ? (
                  <Badge tone="muted">Coming soon</Badge>
                ) : null}
              </div>
              <p className="truncate text-xs text-ink-500">
                {linked.facebook.linked
                  ? [linked.facebook.name, linked.facebook.email].filter(Boolean).join(' · ') || 'Linked for Facebook Sign-In'
                  : linked.facebook.enabled
                    ? 'Link your Facebook account (works with phone-only FB accounts too).'
                    : 'Facebook linking will activate once Meta credentials are configured.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {linked.facebook.linked ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canUnlinkFacebook}
                title={!canUnlinkFacebook ? 'Set an Arbiter password before unlinking your only sign-in method.' : undefined}
                onClick={() => setUnlinkTarget('facebook')}
              >
                <Unlink className="size-3.5" aria-hidden /> Unlink
              </Button>
            ) : linked.facebook.enabled ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={linkingProvider !== null}
                onClick={() => void startFacebookLink()}
              >
                {linkingProvider === 'facebook' ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Link2 className="size-3.5" aria-hidden />
                )}
                Link Facebook
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!linked.has_password && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
          You signed up with a social account and don&apos;t have an Arbiter password yet. Set one below to enable email/password sign-in or unlink your only provider.
        </p>
      )}

      <Modal
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        title={`Unlink ${unlinkTarget === 'google' ? 'Google' : 'Facebook'} Account`}
        busy={unlinking}
        footer={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setUnlinkTarget(null)} disabled={unlinking}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="bg-red-600 text-white hover:bg-red-700"
              loading={unlinking}
              onClick={() => void confirmUnlink()}
            >
              Unlink Account
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-600">
          Are you sure you want to unlink your{' '}
          <strong className="text-brand-black">{unlinkTarget === 'google' ? 'Google' : 'Facebook'}</strong> account?
          Your orders, loyalty stamps, and Arbiter Pass will remain intact, and you can re-link it anytime.
        </p>
      </Modal>
    </section>
  );
}
