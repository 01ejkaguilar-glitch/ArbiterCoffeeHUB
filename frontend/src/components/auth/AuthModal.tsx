import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { FacebookSignInButton } from '@/components/auth/FacebookSignInButton';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth, type AuthModalMode } from '@/context/AuthContext';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import {
  PH_PHONE_REGEX,
  checkPasswordStrength,
  safeRedirectPath,
} from '@/lib/auth';
import { cn } from '@/lib/utils';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .regex(/[a-z]/, 'Include at least one lowercase letter.')
  .regex(/[A-Z]/, 'Include at least one uppercase letter.')
  .regex(/\d/, 'Include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Include at least one special character.');

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const twoFaSchema = z.object({
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter the 6-digit verification code.'),
});

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(255),
    email: z.string().trim().email('Please enter a valid email address.').max(255),
    phone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s-]/g, ''))
      .refine((v) => v === '' || PH_PHONE_REGEX.test(v), 'Enter a valid PH mobile number (e.g. 09772788903).'),
    password: strongPasswordSchema,
    password_confirmation: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.password_confirmation, {
    message: 'Password confirmation does not match.',
    path: ['password_confirmation'],
  });

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

const resetSchema = z
  .object({
    email: z.string().trim().email('Valid email is required.'),
    token: z.string().trim().min(1, 'Reset token is required.'),
    password: strongPasswordSchema,
    password_confirmation: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((d) => d.password === d.password_confirmation, {
    message: 'Password confirmation does not match.',
    path: ['password_confirmation'],
  });

type LoginValues = z.infer<typeof loginSchema>;
type TwoFaValues = z.infer<typeof twoFaSchema>;
type RegisterValues = z.infer<typeof registerSchema>;
type ForgotValues = z.infer<typeof forgotSchema>;
type ResetValues = z.infer<typeof resetSchema>;

function isAuthModalMode(value: string | null): value is AuthModalMode {
  return value === 'login' || value === 'register' || value === 'forgot' || value === 'reset';
}

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    authModalNextPath,
    openAuthModal,
    setAuthModalMode,
    closeAuthModal,
    isAuthenticated,
    isLoading,
    login,
    loginWithGoogle,
    verifyTwoFa,
    register: registerAccount,
  } = useAuth();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [tempToken, setTempToken] = useState<string | null>(null);
  const [forgotSent, setForgotSent] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const twoFaForm = useForm<TwoFaValues>({
    resolver: zodResolver(twoFaSchema),
    defaultValues: { code: '' },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', password_confirmation: '' },
  });

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '', token: '', password: '', password_confirmation: '' },
  });

  const passwordValue = registerForm.watch('password');
  const checks = checkPasswordStrength(passwordValue);

  const resetPasswordValue = resetForm.watch('password');
  const resetChecks = checkPasswordStrength(resetPasswordValue);

  // Open modal automatically when navigated to /?auth=login|register|forgot|reset
  useEffect(() => {
    if (isLoading) return;
    const rawAuth = searchParams.get('auth');
    if (!isAuthModalMode(rawAuth)) return;

    const rawNext = searchParams.get('next');
    const parsedNext = safeRedirectPath(rawNext, '') || null;
    const token = searchParams.get('token') ?? '';
    const email = searchParams.get('email') ?? '';

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('auth');
    nextParams.delete('next');
    nextParams.delete('token');
    nextParams.delete('email');
    setSearchParams(nextParams, { replace: true });

    if (isAuthenticated) {
      navigate(parsedNext || '/account', { replace: true });
    } else {
      if (rawAuth === 'reset') {
        resetForm.reset({ email, token, password: '', password_confirmation: '' });
      }
      openAuthModal(rawAuth, parsedNext);
    }
  }, [isAuthenticated, isLoading, navigate, openAuthModal, resetForm, searchParams, setSearchParams]);

  // Reset transient modal state on mode change or close
  useEffect(() => {
    setServerError(null);
    setTempToken(null);
    setForgotSent(false);
    setResetDone(false);
    setGoogleLoading(false);
  }, [authModalMode, authModalOpen]);

  // Body scroll lock & Escape handler while open
  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [authModalOpen, closeAuthModal]);

  const finishAuthSuccess = () => {
    const target = authModalNextPath;
    loginForm.reset();
    twoFaForm.reset();
    registerForm.reset();
    forgotForm.reset();
    resetForm.reset({ email: '', token: '', password: '', password_confirmation: '' });
    closeAuthModal();
    if (target) {
      navigate(target, { replace: true });
    }
  };

  const onLogin = async (values: LoginValues) => {
    setServerError(null);
    try {
      const result = await login(values.email, values.password);
      if (result.requires_2fa && result.temp_token) {
        setTempToken(result.temp_token);
        return;
      }
      finishAuthSuccess();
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

  const onGoogleAuth = async (payload: { credential?: string; access_token?: string }) => {
    setServerError(null);
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle(payload);
      if (result.requires_2fa && result.temp_token) {
        setTempToken(result.temp_token);
        return;
      }
      finishAuthSuccess();
    } catch (err) {
      setServerError(errorMessage(err, 'Google Sign-In failed. Please try again.'));
    } finally {
      setGoogleLoading(false);
    }
  };

  const onVerify2fa = async (values: TwoFaValues) => {
    if (!tempToken) return;
    setServerError(null);
    try {
      await verifyTwoFa(tempToken, values.code);
      finishAuthSuccess();
    } catch (err) {
      const fields = validationErrors(err);
      if (fields.code) twoFaForm.setError('code', { message: fields.code });
      else setServerError(errorMessage(err, 'Invalid verification code.'));
    }
  };

  const onRegister = async (values: RegisterValues) => {
    setServerError(null);
    try {
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        password_confirmation: values.password_confirmation,
        ...(values.phone ? { phone: values.phone } : {}),
      });
      finishAuthSuccess();
    } catch (err) {
      const fields = validationErrors(err);
      for (const [k, v] of Object.entries(fields)) {
        if (k in values) registerForm.setError(k as keyof RegisterValues, { message: v });
      }
      if (Object.keys(fields).length === 0) setServerError(errorMessage(err));
    }
  };

  const onForgot = async (values: ForgotValues) => {
    setServerError(null);
    try {
      await postData('/auth/forgot-password', values);
      setForgotSent(true);
    } catch (err) {
      setServerError(errorMessage(err));
    }
  };

  const onReset = async (values: ResetValues) => {
    setServerError(null);
    try {
      await postData('/auth/reset-password', values);
      loginForm.setValue('email', values.email);
      resetForm.reset({ email: '', token: '', password: '', password_confirmation: '' });
      setResetDone(true);
    } catch (err) {
      const fields = validationErrors(err);
      for (const [k, v] of Object.entries(fields)) {
        if (k in values) resetForm.setError(k as keyof ResetValues, { message: v });
      }
      if (Object.keys(fields).length === 0) setServerError(errorMessage(err));
    }
  };

  const heading = tempToken
    ? 'Two-Factor Verification'
    : authModalMode === 'register'
      ? 'Create your account'
      : authModalMode === 'forgot'
        ? 'Reset password'
        : authModalMode === 'reset'
          ? 'Set a new password'
          : 'Welcome back';

  const subtitle = tempToken
    ? 'Enter the 6-digit code from your authenticator app.'
    : authModalMode === 'register'
      ? 'Order ahead, get delivery in Bongabong, and earn rewards.'
      : authModalMode === 'forgot'
        ? "Enter your account email and we'll send a reset link."
        : authModalMode === 'reset'
          ? 'Use 8+ characters with uppercase, lowercase, number, and symbol.'
          : 'Sign in to track orders, redeem rewards, and reorder favorites.';

  const showModeTabs = !tempToken && authModalMode !== 'forgot' && authModalMode !== 'reset';

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={heading}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeAuthModal}
            className="fixed inset-0 bg-brand-black/55 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cn(
              'relative z-10 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-ink-100 bg-white p-4 pb-safe shadow-2xl sm:rounded-3xl sm:p-8',
              authModalMode === 'register' ? 'sm:max-w-lg' : 'sm:max-w-md',
            )}
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close authentication modal"
              className="absolute top-4 right-4 flex size-10 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-ink-100 hover:text-brand-black"
            >
              <X className="size-5" />
            </button>

            <div className="mb-3.5 flex flex-col items-center text-center sm:mb-5">
              <Logo showText={false} />
              <h2 className="mt-2 font-display text-xl font-bold text-brand-black sm:mt-3 sm:text-3xl">{heading}</h2>
              <p className="mt-1 text-xs text-ink-500 sm:mt-1.5 sm:text-sm">{subtitle}</p>
            </div>

            {showModeTabs && (
              <div className="mb-3.5 grid grid-cols-2 rounded-full bg-ink-100 p-1 sm:mb-5" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'login'}
                  onClick={() => setAuthModalMode('login')}
                  className={cn(
                    'h-9 rounded-full text-xs font-semibold transition-all sm:h-10 sm:text-sm',
                    authModalMode === 'login' ? 'bg-white text-brand-black shadow-soft' : 'text-ink-500 hover:text-brand-black',
                  )}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authModalMode === 'register'}
                  onClick={() => setAuthModalMode('register')}
                  className={cn(
                    'h-9 rounded-full text-xs font-semibold transition-all sm:h-10 sm:text-sm',
                    authModalMode === 'register' ? 'bg-white text-brand-black shadow-soft' : 'text-ink-500 hover:text-brand-black',
                  )}
                >
                  Create Account
                </button>
              </div>
            )}

            {serverError && (
              <div role="alert" className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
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
            ) : authModalMode === 'register' ? (
              <form key="register-form" onSubmit={registerForm.handleSubmit(onRegister)} noValidate className="space-y-4">
                <Field label="Full Name" required error={registerForm.formState.errors.name?.message}>
                  {(p) => <Input {...p} {...registerForm.register('name')} placeholder="Juan Dela Cruz" autoComplete="name" />}
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Email Address" required error={registerForm.formState.errors.email?.message}>
                    {(p) => <Input {...p} {...registerForm.register('email')} type="text" inputMode="email" placeholder="you@example.com" autoComplete="username" />}
                  </Field>
                  <Field label="Mobile Number" hint="Optional (09XXXXXXXXX)" error={registerForm.formState.errors.phone?.message}>
                    {(p) => <Input {...p} {...registerForm.register('phone')} type="tel" placeholder="0977 278 8903" autoComplete="tel" />}
                  </Field>
                </div>

                <Field label="Password" required error={registerForm.formState.errors.password?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      {...registerForm.register('password')}
                      type="password"
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                    />
                  )}
                </Field>

                <ul className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-2xl bg-ink-50 p-3 text-xs">
                  {[
                    [checks.minLength, '8+ characters'],
                    [checks.uppercase, 'Uppercase letter'],
                    [checks.lowercase, 'Lowercase letter'],
                    [checks.number, 'Number (0–9)'],
                    [checks.special, 'Special character'],
                  ].map(([ok, label]) => (
                    <li
                      key={String(label)}
                      className={cn('flex items-center gap-1.5', ok ? 'font-medium text-brand-green-dark' : 'text-ink-500')}
                    >
                      <Check className={cn('size-3.5', ok ? 'opacity-100' : 'opacity-30')} aria-hidden />
                      {label}
                    </li>
                  ))}
                </ul>

                <Field label="Confirm Password" required error={registerForm.formState.errors.password_confirmation?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      {...registerForm.register('password_confirmation')}
                      type="password"
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                    />
                  )}
                </Field>

                <Button type="submit" size="lg" loading={registerForm.formState.isSubmitting} className="w-full">
                  <UserPlus className="size-4" aria-hidden /> Create Account
                </Button>

                <GoogleSignInButton
                  mode="register"
                  loading={googleLoading}
                  nextPath={authModalNextPath}
                  onAuth={onGoogleAuth}
                  onError={setServerError}
                />
                <FacebookSignInButton
                  mode="register"
                  nextPath={authModalNextPath}
                  onError={setServerError}
                />
              </form>
            ) : authModalMode === 'forgot' ? (
              <div className="space-y-5">
                {forgotSent ? (
                  <div className="rounded-2xl bg-leaf-50 p-5 text-center">
                    <CheckCircle2 className="mx-auto size-10 text-brand-green-dark" />
                    <p className="mt-3 font-semibold text-brand-black">Check your inbox</p>
                    <p className="mt-1 text-sm text-ink-700">
                      If an account with that email exists, a password reset link has been sent.
                    </p>
                  </div>
                ) : (
                  <form key="forgot-form" onSubmit={forgotForm.handleSubmit(onForgot)} noValidate className="space-y-4">
                    <Field label="Email Address" required error={forgotForm.formState.errors.email?.message}>
                      {(p) => <Input {...p} {...forgotForm.register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
                    </Field>
                    <Button type="submit" size="lg" loading={forgotForm.formState.isSubmitting} className="w-full">
                      <Mail className="size-4" aria-hidden /> Send Reset Link
                    </Button>
                  </form>
                )}

                <div className="flex flex-col items-center gap-2 text-center">
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('reset')}
                    className="text-xs font-medium text-ink-500 hover:text-brand-black"
                  >
                    Have a reset token?
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green-dark hover:text-brand-green"
                  >
                    <ArrowLeft className="size-4" aria-hidden /> Back to Sign In
                  </button>
                </div>
              </div>
            ) : authModalMode === 'reset' ? (
              <div className="space-y-5">
                {resetDone ? (
                  <div className="rounded-2xl bg-leaf-50 p-6 text-center">
                    <CheckCircle2 className="mx-auto size-10 text-brand-green-dark" />
                    <p className="mt-3 font-semibold text-brand-black">Password updated</p>
                    <p className="mt-1 text-sm text-ink-700">You can now sign in with your new password.</p>
                    <Button type="button" onClick={() => setAuthModalMode('login')} className="mt-5 w-full">
                      Sign In
                    </Button>
                  </div>
                ) : (
                  <form key="reset-form" onSubmit={resetForm.handleSubmit(onReset)} noValidate className="space-y-4">
                    <Field label="Email Address" required error={resetForm.formState.errors.email?.message}>
                      {(p) => <Input {...p} {...resetForm.register('email')} type="text" inputMode="email" placeholder="you@example.com" autoComplete="username" />}
                    </Field>
                    <Field label="Reset Token" required error={resetForm.formState.errors.token?.message}>
                      {(p) => <Input {...p} {...resetForm.register('token')} placeholder="Paste the token from your email" />}
                    </Field>
                    <Field label="New Password" required error={resetForm.formState.errors.password?.message}>
                      {(p) => (
                        <Input
                          {...p}
                          {...resetForm.register('password')}
                          type="password"
                          placeholder="At least 8 characters"
                          autoComplete="new-password"
                        />
                      )}
                    </Field>

                    <ul className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-2xl bg-ink-50 p-3 text-xs">
                      {[
                        [resetChecks.minLength, '8+ characters'],
                        [resetChecks.uppercase, 'Uppercase letter'],
                        [resetChecks.lowercase, 'Lowercase letter'],
                        [resetChecks.number, 'Number (0–9)'],
                        [resetChecks.special, 'Special character'],
                      ].map(([ok, label]) => (
                        <li
                          key={String(label)}
                          className={cn('flex items-center gap-1.5', ok ? 'font-medium text-brand-green-dark' : 'text-ink-500')}
                        >
                          <Check className={cn('size-3.5', ok ? 'opacity-100' : 'opacity-30')} aria-hidden />
                          {label}
                        </li>
                      ))}
                    </ul>

                    <Field label="Confirm Password" required error={resetForm.formState.errors.password_confirmation?.message}>
                      {(p) => (
                        <Input
                          {...p}
                          {...resetForm.register('password_confirmation')}
                          type="password"
                          placeholder="Re-enter password"
                          autoComplete="new-password"
                        />
                      )}
                    </Field>
                    <Button type="submit" size="lg" loading={resetForm.formState.isSubmitting} className="w-full">
                      <KeyRound className="size-4" aria-hidden /> Update Password
                    </Button>
                  </form>
                )}

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('login')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green-dark hover:text-brand-green"
                  >
                    <ArrowLeft className="size-4" aria-hidden /> Back to Sign In
                  </button>
                </div>
              </div>
            ) : (
              <form key="login-form" onSubmit={loginForm.handleSubmit(onLogin)} noValidate className="space-y-4">
                <Field label="Email Address" required error={loginForm.formState.errors.email?.message}>
                  {(p) => <Input {...p} {...loginForm.register('email')} type="text" inputMode="email" placeholder="you@example.com" autoComplete="username" />}
                </Field>

                <Field label="Password" required error={loginForm.formState.errors.password?.message}>
                  {(p) => (
                    <Input
                      {...p}
                      {...loginForm.register('password')}
                      type="password"
                      placeholder="••••••••••••"
                      autoComplete="current-password"
                    />
                  )}
                </Field>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setAuthModalMode('forgot')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-green-dark hover:text-brand-green"
                  >
                    <KeyRound className="size-3.5" aria-hidden /> Forgot password?
                  </button>
                </div>

                <Button type="submit" size="lg" loading={loginForm.formState.isSubmitting} className="w-full">
                  <Lock className="size-4" aria-hidden /> Sign In <ArrowRight className="size-4" aria-hidden />
                </Button>

                <GoogleSignInButton
                  mode="login"
                  loading={googleLoading}
                  nextPath={authModalNextPath}
                  onAuth={onGoogleAuth}
                  onError={setServerError}
                />
                <FacebookSignInButton
                  mode="login"
                  nextPath={authModalNextPath}
                  onError={setServerError}
                />
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
