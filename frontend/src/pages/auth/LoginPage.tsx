import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { errorMessage, validationErrors } from '@/lib/api';
import { safeRedirectPath } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const twoFaSchema = z.object({
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter the 6-digit verification code.'),
});

type LoginValues = z.infer<typeof loginSchema>;
type TwoFaValues = z.infer<typeof twoFaSchema>;

export default function LoginPage() {
  const { login, verifyTwoFa } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeRedirectPath(searchParams.get('next'), '/account');

  const [tempToken, setTempToken] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const twoFaForm = useForm<TwoFaValues>({
    resolver: zodResolver(twoFaSchema),
    defaultValues: { code: '' },
  });

  const onLogin = async (values: LoginValues) => {
    setServerError(null);
    try {
      const result = await login(values.email, values.password);
      if (result.requires_2fa && result.temp_token) {
        setTempToken(result.temp_token);
        return;
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      const fields = validationErrors(err);
      for (const [k, v] of Object.entries(fields)) {
        if (k in values) loginForm.setError(k as keyof LoginValues, { message: v });
      }
      if (Object.keys(fields).length === 0) {
        setServerError(errorMessage(err, 'Invalid email or password.'));
      }
    }
  };

  const onVerify2fa = async (values: TwoFaValues) => {
    if (!tempToken) return;
    setServerError(null);
    try {
      await verifyTwoFa(tempToken, values.code);
      navigate(nextPath, { replace: true });
    } catch (err) {
      const fields = validationErrors(err);
      if (fields.code) twoFaForm.setError('code', { message: fields.code });
      else setServerError(errorMessage(err, 'Invalid verification code.'));
    }
  };

  return (
    <section className="flex min-h-[85dvh] items-center justify-center bg-ink-50 pt-28 pb-20">
      <Seo title="Sign In" description="Sign in to your Arbiter Coffee Hub account." path="/login" />
      <div className="container-page max-w-md">
        <div className="rounded-3xl border border-ink-100 bg-white p-7 shadow-soft sm:p-9">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo showText={false} />
            <h1 className="mt-4 font-display text-3xl font-bold text-brand-black">
              {tempToken ? 'Two-Factor Verification' : 'Welcome back'}
            </h1>
            <p className="mt-1.5 text-sm text-ink-500">
              {tempToken
                ? 'Enter the 6-digit code from your authenticator app.'
                : 'Sign in to track orders, redeem rewards, and reorder favorites.'}
            </p>
          </div>

          {serverError && (
            <div role="alert" className="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          {tempToken ? (
            <form onSubmit={twoFaForm.handleSubmit(onVerify2fa)} noValidate className="space-y-5">
              <Field label="6-Digit Code" required error={twoFaForm.formState.errors.code?.message}>
                {(p) => (
                  <Input
                    {...p}
                    {...twoFaForm.register('code')}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    className="text-center font-mono text-xl tracking-[0.35em]"
                  />
                )}
              </Field>
              <Button type="submit" size="lg" loading={twoFaForm.formState.isSubmitting} className="w-full">
                <ShieldCheck className="size-4" aria-hidden /> Verify & Continue
              </Button>
              <button
                type="button"
                onClick={() => {
                  setTempToken(null);
                  setServerError(null);
                }}
                className="w-full text-center text-sm font-medium text-ink-500 hover:text-brand-black"
              >
                Use a different account
              </button>
            </form>
          ) : (
            <form onSubmit={loginForm.handleSubmit(onLogin)} noValidate className="space-y-4">
              <Field label="Email Address" required error={loginForm.formState.errors.email?.message}>
                {(p) => <Input {...p} {...loginForm.register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
              </Field>

              <Field label="Password" required error={loginForm.formState.errors.password?.message}>
                {(p) => <Input {...p} {...loginForm.register('password')} type="password" placeholder="••••••••••••" autoComplete="current-password" />}
              </Field>

              <div className="flex justify-end">
                <Link to="/forgot-password" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green-dark hover:text-brand-green">
                  <KeyRound className="size-3.5" aria-hidden /> Forgot password?
                </Link>
              </div>

              <Button type="submit" size="lg" loading={loginForm.formState.isSubmitting} className="w-full">
                <Lock className="size-4" aria-hidden /> Sign In <ArrowRight className="size-4" aria-hidden />
              </Button>
            </form>
          )}

          <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
            New to Arbiter Coffee?{' '}
            <Link
              to={`/register${nextPath !== '/account' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
              className="font-semibold text-brand-green-dark hover:text-brand-green"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
