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
  buildFacebookNativeCallbackDeepLink,
  consumeFacebookOAuthSession,
  isNativeFacebookOAuthState,
} from '@/lib/facebookOAuth';
import { isNativeApp } from '@/lib/nativeApp';
import HomePage from '@/pages/HomePage';

function sanitizeDestination(nextPath: string | null): string {
  const safe = safeRedirectPath(nextPath, '/');
  if (safe.startsWith('/auth/facebook/callback')) {
    return '/';
  }
  return safe;
}

export default function FacebookCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { loginWithFacebook, verifyTwoFa, refreshUser, openAuthModal } = useAuth();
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

    if (!isNativeApp() && isNativeFacebookOAuthState(state)) {
      const deepLink = buildFacebookNativeCallbackDeepLink(window.location.search);
      window.history.replaceState({}, '', '/auth/facebook/callback');
      setNativeHandoffUrl(deepLink);
      window.location.href = deepLink;
      return;
    }

    window.history.replaceState({}, '', '/auth/facebook/callback');

    const session = consumeFacebookOAuthSession();
    const linking = session?.intent === 'link';
    setIsLinkMode(linking);
    const defaultDest = linking ? '/account/profile?tab=security&linked=facebook' : '/';
    const target = sanitizeDestination(session?.nextPath ?? defaultDest);
    setNextPath(target);

    if (oauthError) {
      if (oauthError === 'access_denied') {
        setError(linking ? 'Linking your Facebook account was cancelled.' : 'Facebook Sign-In was cancelled.');
      } else {
        setError(oauthErrorDescription || (linking ? 'Could not link your Facebook account.' : 'Facebook Sign-In failed. Please try again.'));
      }
      return;
    }

    if (!code || !state || !session || session.state !== state) {
      setError('Your Facebook session expired or could not be verified. Please try again.');
      return;
    }

    if (linking) {
      void postData('/auth/link/facebook', {
        code,
        redirect_uri: session.redirectUri,
      })
        .then(async () => {
          await refreshUser();
          await queryClient.invalidateQueries({ queryKey: ['auth', 'linked-accounts'] });
          navigate('/account/profile?tab=security&linked=facebook', { replace: true });
        })
        .catch((err) => {
          setError(errorMessage(err, 'Unable to link your Facebook account. Please try again.'));
        });
      return;
    }

    void loginWithFacebook({
      code,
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
        setError(errorMessage(err, 'Facebook Sign-In failed. Please try again.'));
      });
  }, [loginWithFacebook, navigate, queryClient, refreshUser]);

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
    navigate(isLinkMode ? '/account/profile?tab=security' : '/', { replace: true });
  }, [canDismiss, isLinkMode, navigate]);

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

  return (
    <>
      <Seo title="Signing in with Facebook" path="/auth/facebook/callback" />
      <HomePage />

      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/55 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Facebook authentication"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleClose();
        }}
      >
        <div className="relative w-full max-w-md rounded-3xl border border-ink-100 bg-white p-6 shadow-2xl sm:p-8">
          {canDismiss && (
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Facebook modal"
              className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-brand-black"
            >
              <X className="size-4.5" aria-hidden />
            </button>
          )}

          <div className="mb-5 flex justify-center">
            <img src="/icons/mark-color.png" alt="Arbiter Coffee Shop" className="h-10 w-auto object-contain" />
          </div>

          {nativeHandoffUrl ? (
            <div className="space-y-5 py-3 text-center">
              <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-leaf-50 ring-1 ring-brand-green/20">
                <CheckCircle2 className="size-8 text-brand-green-dark" aria-hidden />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-brand-black">Returning to Arbiter Coffee Shop</h2>
                <p className="mt-1.5 text-sm text-ink-600">
                  Facebook authentication is ready. If the app does not reopen automatically, tap below:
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
            <form onSubmit={(e) => void handleTwoFaSubmit(e)} noValidate className="space-y-5">
              <div className="text-center">
                <h2 className="font-display text-2xl font-bold text-brand-black">Two-Factor Verification</h2>
                <p className="mt-1.5 text-sm text-ink-500">Enter the 6-digit code from your authenticator app.</p>
              </div>
              {twoFaError && (
                <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {twoFaError}
                </div>
              )}
              <Field label="6-Digit Code" required>
                {(p) => (
                  <Input
                    {...p}
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value)}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    className="text-center font-mono text-xl tracking-[0.35em]"
                  />
                )}
              </Field>
              <Button type="submit" size="lg" loading={verifyingTwoFa} className="w-full">
                <ShieldCheck className="size-4" aria-hidden /> Verify &amp; Continue
              </Button>
            </form>
          ) : error ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="size-7" aria-hidden />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-brand-black">
                  {isLinkMode ? 'Could not link Facebook' : 'Facebook Sign-In failed'}
                </h2>
                <p className="mt-1.5 text-sm text-ink-600">{error}</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  className="flex-1"
                  onClick={() => {
                    if (isLinkMode) {
                      navigate('/account/profile?tab=security', { replace: true });
                    } else {
                      navigate('/', { replace: true });
                      openAuthModal('login');
                    }
                  }}
                >
                  {isLinkMode ? 'Back to Security' : 'Back to Sign In'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 py-4 text-center">
              <Loader2 className="mx-auto size-10 animate-spin text-brand-green-dark" aria-hidden />
              <div>
                <h2 className="font-display text-xl font-bold text-brand-black">
                  {isLinkMode ? 'Linking your Facebook account...' : 'Signing in with Facebook...'}
                </h2>
                <p className="mt-1 text-sm text-ink-500">Please wait a moment while we verify your account.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
