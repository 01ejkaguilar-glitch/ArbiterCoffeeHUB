import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { errorMessage } from '@/lib/api';
import { safeRedirectPath } from '@/lib/auth';
import { consumeGoogleOAuthSession } from '@/lib/googleOAuth';

function sanitizeDestination(nextPath: string | null): string {
  const safe = safeRedirectPath(nextPath, '/');
  if (safe.startsWith('/auth/google/callback')) {
    return '/';
  }
  return safe;
}

export default function GoogleCallbackPage() {
  const navigate = useNavigate();
  const { loginWithGoogle, verifyTwoFa, openAuthModal } = useAuth();
  const handledRef = useRef(false);

  const [error, setError] = useState<string | null>(null);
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

    // Immediately strip single-use code/state from the browser address bar and history.
    window.history.replaceState({}, '', '/auth/google/callback');

    const session = consumeGoogleOAuthSession();
    const target = sanitizeDestination(session?.nextPath ?? null);
    setNextPath(target);

    if (oauthError) {
      if (oauthError === 'access_denied') {
        setError('Google Sign-In was cancelled.');
      } else {
        setError(oauthErrorDescription || 'Google Sign-In failed. Please try again.');
      }
      return;
    }

    if (!code || !state || !session || session.state !== state) {
      setError('Your Google Sign-In session expired or could not be verified. Please try again.');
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
  }, [loginWithGoogle, navigate]);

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

  return (
    <section className="relative flex min-h-[82dvh] items-center justify-center overflow-hidden bg-linear-to-b from-leaf-50/70 via-white to-ink-50/60 px-4 pt-24 pb-16">
      <Seo title="Signing in with Google" path="/auth/google/callback" />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,146,69,0.12),transparent_60%)]"
      />

      <div className="relative w-full max-w-md rounded-3xl border border-ink-100 bg-white p-6 shadow-lift sm:p-8">
        <div className="mb-5 flex justify-center">
          <img
            src="/icons/mark-color.png"
            alt="Arbiter Coffee Shop"
            className="h-10 w-auto object-contain"
          />
        </div>

        {tempToken ? (
          <form onSubmit={handleTwoFaSubmit} className="space-y-5">
            <div className="text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20">
                <ShieldCheck className="size-7" aria-hidden />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-brand-black">
                Two-Factor Verification
              </h1>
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
              <h1 className="font-display text-2xl font-bold text-brand-black">
                Google Sign-In Failed
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{error}</p>
            </div>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <Button
                type="button"
                className="w-full sm:w-auto"
                onClick={() => {
                  navigate('/', { replace: true });
                  openAuthModal('login', nextPath === '/' ? null : nextPath);
                }}
              >
                Try Again
              </Button>
              <ButtonLink to="/" variant="outline" className="w-full sm:w-auto">
                Back to Home
              </ButtonLink>
            </div>
          </div>
        ) : (
          <div className="space-y-5 py-4 text-center">
            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-leaf-50 ring-1 ring-brand-green/20">
              <Loader2 className="size-8 animate-spin text-brand-green-dark" aria-hidden />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-black">
                Completing Sign-In
              </h1>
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
    </section>
  );
}
