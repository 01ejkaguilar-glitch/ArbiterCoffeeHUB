import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { errorMessage, postData } from '@/lib/api';
import { safeRedirectPath } from '@/lib/auth';
import {
  buildNativeCallbackDeepLink,
  consumeGoogleOAuthSession,
  isNativeOAuthState,
} from '@/lib/googleOAuth';
import { isNativeApp } from '@/lib/nativeApp';
import HomePage from '@/pages/HomePage';

function sanitizeDestination(nextPath: string | null): string {
  const safe = safeRedirectPath(nextPath, '/');
  if (safe.startsWith('/auth/google/callback')) {
    return '/';
  }
  return safe;
}

export default function GoogleCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { loginWithGoogle, verifyTwoFa, refreshUser, openAuthModal } = useAuth();
  const handledRef = useRef(false);

  const [isLinkMode, setIsLinkMode] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [nativeHandoffUrl, setNativeHandoffUrl] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState<string>('/');
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [verifyingTwoFa, setVerifyingTwoFa] = useState(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const oauthError = params.get('error');
    const oauthErrorDescription = params.get('error_description');

    // If this callback landed in Chrome Custom Tabs / Safari after a native app sign-in,
    // bounce the single-use code + state back into the installed Capacitor app.
    if (!isNativeApp() && isNativeOAuthState(state)) {
      const deepLink = buildNativeCallbackDeepLink(window.location.search);
      window.history.replaceState({}, '', '/auth/google/callback');
      setNativeHandoffUrl(deepLink);
      window.location.href = deepLink;
      return;
    }

    // Immediately strip single-use code/state from the browser address bar and history.
    window.history.replaceState({}, '', '/auth/google/callback');

    const session = consumeGoogleOAuthSession();
    const linking = session?.intent === 'link';
    setIsLinkMode(linking);
    const defaultDest = linking ? '/account/profile?tab=security&linked=google' : '/';
    const target = sanitizeDestination(session?.nextPath ?? defaultDest);
    setNextPath(target);

    if (oauthError) {
      if (oauthError === 'access_denied') {
        setError(linking ? 'Linking your Google account was cancelled.' : 'Google Sign-In was cancelled.');
      } else {
        setError(oauthErrorDescription || (linking ? 'Could not link your Google account.' : 'Google Sign-In failed. Please try again.'));
      }
      return;
    }

    if (!code || !state || !session || session.state !== state) {
      setError('Your Google session expired or could not be verified. Please try again.');
      return;
    }

    if (linking) {
      void postData('/auth/link/google', {
        code,
        code_verifier: session.codeVerifier,
        redirect_uri: session.redirectUri,
      })
        .then(async () => {
          await refreshUser();
          await queryClient.invalidateQueries({ queryKey: ['auth', 'linked-accounts'] });
          navigate('/account/profile?tab=security&linked=google', { replace: true });
        })
        .catch((err) => {
          setError(errorMessage(err, 'Unable to link your Google account. Please try again.'));
        });
      return;
    }

    void loginWithGoogle({
      code,
      code_verifier: session.codeVerifier,
      redirect_uri: session.redirectUri,
    })
      .then((result) => {
        if (result.requires_2fa && result.temp_token) {
          setTempToken(result.temp_token);
          return;
        }
        navigate(target, { replace: true });
      })
      .catch((err) => {
        setError(errorMessage(err, 'Google Sign-In failed. Please try again.'));
      });
  }, [loginWithGoogle, navigate, queryClient, refreshUser]);

  const handleTwoFaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) return;

    const trimmed = twoFaCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setTwoFaError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setTwoFaError(null);
    setVerifyingTwoFa(true);
    try {
      await verifyTwoFa(tempToken, trimmed);
      navigate(nextPath, { replace: true });
    } catch (err) {
      setTwoFaError(errorMessage(err, 'Invalid verification code.'));
    } finally {
      setVerifyingTwoFa(false);
    }
  };

  const canDismiss = Boolean(error || tempToken);

  const handleClose = useCallback(() => {
    if (!canDismiss) return;
    navigate('/', { replace: true });
  }, [canDismiss, navigate]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!canDismiss) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canDismiss, handleClose]);

  const modalTitleId = tempToken
    ? 'google-callback-2fa-title'
    : error
      ? 'google-callback-error-title'
      : 'google-callback-loading-title';

  return (
    <>
      <Seo title="Signing in with Google" path="/auth/google/callback" />
      <HomePage />

      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/55 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-labelledby={modalTitleId}
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
      >
        <div className="relative w-full max-w-md rounded-3xl border border-ink-100 bg-white p-6 shadow-2xl sm:p-8">
          {canDismiss && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close sign-in modal"
              className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-brand-black"
            >
              <X className="size-4.5" aria-hidden />
            </button>
          )}

          <div className="mb-5 flex justify-center">
            <img
              src="/icons/mark-color.png"
              alt="Arbiter Coffee Shop"
              className="h-10 w-auto object-contain"
            />
          </div>

          {nativeHandoffUrl ? (
            <div className="space-y-5 py-3 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-leaf-50 ring-1 ring-brand-green/20">
                <CheckCircle2 className="size-8 text-brand-green-dark" aria-hidden />
              </div>
              <div>
                <h2 id={modalTitleId} className="font-display text-2xl font-bold text-brand-black">
                  Returning to Arbiter Coffee Shop
                </h2>
                <p className="mt-1.5 text-sm text-ink-600">
                  Google Sign-In is ready. If the app does not reopen automatically, tap below:
                </p>
              </div>
              <a
                href={nativeHandoffUrl}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-brand-green-dark px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-green"
              >
                Open Arbiter Coffee Shop
              </a>
            </div>
          ) : tempToken ? (
            <form onSubmit={handleTwoFaSubmit} className="space-y-5">
              <div className="text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20">
                  <ShieldCheck className="size-7" aria-hidden />
                </div>
                <h2 id={modalTitleId} className="mt-4 font-display text-2xl font-bold text-brand-black">
                  Two-Factor Verification
                </h2>
                <p className="mt-1.5 text-sm text-ink-600">
                  Enter the 6-digit code from your authenticator app to finish signing in.
                </p>
              </div>

              {twoFaError && (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {twoFaError}
                </div>
              )}

              <Field label="Verification Code" required>
                {(p) => (
                  <Input
                    {...p}
                    autoFocus
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="text-center font-mono text-xl tracking-[0.35em]"
                  />
                )}
              </Field>

              <Button type="submit" size="lg" loading={verifyingTwoFa} className="w-full">
                <CheckCircle2 className="size-4" aria-hidden /> Verify &amp; Sign In
              </Button>
            </form>
          ) : error ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-1 ring-red-200">
                <AlertCircle className="size-7" aria-hidden />
              </div>
              <div>
                <h2 id={modalTitleId} className="font-display text-2xl font-bold text-brand-black">
                  {isLinkMode ? 'Could Not Link Google' : 'Google Sign-In Failed'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{error}</p>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    if (isLinkMode) {
                      navigate('/account/profile?tab=security', { replace: true });
                    } else {
                      navigate('/', { replace: true });
                      openAuthModal('login', nextPath === '/' ? null : nextPath);
                    }
                  }}
                >
                  {isLinkMode ? 'Back to Security' : 'Try Again'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={handleClose}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5 py-3 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-leaf-50 ring-1 ring-brand-green/20">
                <Loader2 className="size-8 animate-spin text-brand-green-dark" aria-hidden />
              </div>
              <div>
                <h2 id={modalTitleId} className="font-display text-2xl font-bold text-brand-black">
                  {isLinkMode ? 'Linking Google Account' : 'Completing Sign-In'}
                </h2>
                <p className="mt-1.5 text-sm text-ink-600">
                  Verifying your Google account with Arbiter Coffee Shop…
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1 text-[11px] font-semibold text-ink-500">
                <span className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2.5 py-1 text-brand-green-dark">
                  <span className="size-1.5 rounded-full bg-brand-green" /> Connected
                </span>
                <span className="text-ink-300">→</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-ink-700">
                  <span className="size-1.5 animate-pulse rounded-full bg-brand-green-dark" /> Verifying
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
