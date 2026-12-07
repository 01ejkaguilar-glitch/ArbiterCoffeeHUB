import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, UserPlus } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { errorMessage, validationErrors } from '@/lib/api';
import { PH_PHONE_REGEX, checkPasswordStrength, safeRedirectPath, strongPasswordSchema } from '@/lib/auth';
import { cn } from '@/lib/utils';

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

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = safeRedirectPath(searchParams.get('next'), '/account');
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    watch,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', phone: '', password: '', password_confirmation: '' },
  });

  const passwordValue = watch('password');
  const checks = checkPasswordStrength(passwordValue);

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      await registerAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        password_confirmation: values.password_confirmation,
        ...(values.phone ? { phone: values.phone } : {}),
      });
      navigate(nextPath, { replace: true });
    } catch (err) {
      const fields = validationErrors(err);
      for (const [k, v] of Object.entries(fields)) {
        if (k in values) setError(k as keyof RegisterValues, { message: v });
      }
      if (Object.keys(fields).length === 0) setServerError(errorMessage(err));
    }
  };

  return (
    <section className="flex min-h-[85dvh] items-center justify-center bg-ink-50 pt-28 pb-20">
      <Seo title="Create Account" description="Create an Arbiter Coffee Hub account to order online and earn loyalty points." path="/register" />
      <div className="container-page max-w-lg">
        <div className="rounded-3xl border border-ink-100 bg-white p-7 shadow-soft sm:p-9">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo showText={false} />
            <h1 className="mt-4 font-display text-3xl font-bold text-brand-black">Create your account</h1>
            <p className="mt-1.5 text-sm text-ink-500">Order ahead, get delivery in Bongabong, and earn rewards.</p>
          </div>

          {serverError && (
            <div role="alert" className="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Field label="Full Name" required error={errors.name?.message}>
              {(p) => <Input {...p} {...register('name')} placeholder="Juan Dela Cruz" autoComplete="name" />}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Email Address" required error={errors.email?.message}>
                {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
              </Field>
              <Field label="Mobile Number" hint="Optional (09XXXXXXXXX)" error={errors.phone?.message}>
                {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" autoComplete="tel" />}
              </Field>
            </div>

            <Field label="Password" required error={errors.password?.message}>
              {(p) => <Input {...p} {...register('password')} type="password" placeholder="At least 12 characters" autoComplete="new-password" />}
            </Field>

            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-2xl bg-ink-50 p-3 text-xs">
              {[
                [checks.minLength, '12+ characters'],
                [checks.uppercase, 'Uppercase letter'],
                [checks.lowercase, 'Lowercase letter'],
                [checks.number, 'Number (0–9)'],
                [checks.special, 'Special character'],
              ].map(([ok, label]) => (
                <li key={String(label)} className={cn('flex items-center gap-1.5', ok ? 'font-medium text-brand-green-dark' : 'text-ink-500')}>
                  <Check className={cn('size-3.5', ok ? 'opacity-100' : 'opacity-30')} aria-hidden />
                  {label}
                </li>
              ))}
            </ul>

            <Field label="Confirm Password" required error={errors.password_confirmation?.message}>
              {(p) => <Input {...p} {...register('password_confirmation')} type="password" placeholder="Re-enter password" autoComplete="new-password" />}
            </Field>

            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
              <UserPlus className="size-4" aria-hidden /> Create Account
            </Button>
          </form>

          <p className="mt-6 border-t border-ink-100 pt-5 text-center text-sm text-ink-500">
            Already have an account?{' '}
            <Link
              to={`/login${nextPath !== '/account' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
              className="font-semibold text-brand-green-dark hover:text-brand-green"
            >
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
