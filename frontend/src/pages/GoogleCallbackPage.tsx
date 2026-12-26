import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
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
    <section className="flex min-h-[75dvh] items-center justify-center px-4 pt-28 pb-16">
      <Seo title="Signing in with Google" path="/auth/google/callback" />

      <div className="w-full max-w-md rounded-3xl border border-ink-100 bg-white p-8 shadow-soft">
        {tempToken ? (
          <form onSubmit={handleTwoFaSubmit} className="space-y-5">
            <div className="text-center">
              <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-leaf-50 text-brand-green-dark">
                <ShieldCheck className="size-7" aria-hidden />
              </div>
              <h1 className="mt-4 font-display text-2xl font-bold text-brand-black">Two-Factor Verification</h1>
              <p className="mt-1 text-sm text-ink-600">
                Enter the 6-digit code from your authenticator app to finish signing in.
              </p>
            </div>

            {twoFaError && (
              <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {twoFaError}
              </div>
            )}

            <Field label="Verification Code" required>
              {(p) => (
                <Input
                  {...p}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={twoFaCode}
                  onChange={(e) => setTwoFaCode(e.target.value)}
                />
              )}
            </Field>

            <Button type="submit" size="lg" loading={verifyingTwoFa} className="w-full">
              Verify &amp; Sign In
            </Button>
          </form>
        ) : error ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
              <AlertCircle className="size-7" aria-hidden />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-black">Google Sign-In Failed</h1>
              <p className="mt-2 text-sm text-ink-600">{error}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                type="button"
                onClick={() => {
                  navigate('/', { replace: true });
                  openAuthModal('login', nextPath === '/' ? null : nextPath);
                }}
              >
                Try Again
              </Button>
              <ButtonLink to="/" variant="secondary">
                Back to Home
              </ButtonLink>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-6 text-center">
            <Loader2 className="mx-auto size-10 animate-spin text-brand-green-dark" aria-hidden />
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-black">Completing Sign-In</h1>
              <p className="mt-1 text-sm text-ink-600">Finishing your Google account connection…</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
