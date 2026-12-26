import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { useAuth } from '@/context/AuthContext';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import { strongPasswordSchema } from '@/lib/auth';

const schema = z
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

type Values = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const { openAuthModal } = useAuth();
  const [searchParams] = useSearchParams();
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: searchParams.get('email') ?? '',
      token: searchParams.get('token') ?? '',
      password: '',
      password_confirmation: '',
    },
  });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      await postData('/auth/reset-password', values);
      setDone(true);
    } catch (err) {
      const fields = validationErrors(err);
      for (const [k, v] of Object.entries(fields)) {
        if (k in values) setError(k as keyof Values, { message: v });
      }
      if (Object.keys(fields).length === 0) setServerError(errorMessage(err));
    }
  };

  return (
    <section className="flex min-h-[85dvh] items-center justify-center bg-ink-50 pt-28 pb-20">
      <Seo title="Set New Password" path="/reset-password" />
      <div className="container-page max-w-md">
        <div className="rounded-3xl border border-ink-100 bg-white p-7 shadow-soft sm:p-9">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo showText={false} />
            <h1 className="mt-4 font-display text-3xl font-bold">Set a new password</h1>
            <p className="mt-1.5 text-sm text-ink-500">Use 12+ characters with uppercase, lowercase, number, and symbol.</p>
          </div>

          {done ? (
            <div className="rounded-2xl bg-leaf-50 p-6 text-center">
              <CheckCircle2 className="mx-auto size-10 text-brand-green-dark" />
              <p className="mt-3 font-semibold text-brand-black">Password updated</p>
              <p className="mt-1 text-sm text-ink-700">You can now sign in with your new password.</p>
              <Button type="button" onClick={() => openAuthModal('login', '/account')} className="mt-5 w-full">Sign In</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {serverError && (
                <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{serverError}</div>
              )}
              <Field label="Email Address" required error={errors.email?.message}>
                {(p) => <Input {...p} {...register('email')} type="email" />}
              </Field>
              <Field label="Reset Token" required error={errors.token?.message}>
                {(p) => <Input {...p} {...register('token')} />}
              </Field>
              <Field label="New Password" required error={errors.password?.message}>
                {(p) => <Input {...p} {...register('password')} type="password" autoComplete="new-password" />}
              </Field>
              <Field label="Confirm Password" required error={errors.password_confirmation?.message}>
                {(p) => <Input {...p} {...register('password_confirmation')} type="password" autoComplete="new-password" />}
              </Field>
              <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
                <KeyRound className="size-4" aria-hidden /> Update Password
              </Button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-ink-500">
            <button
              type="button"
              onClick={() => openAuthModal('login', '/account')}
              className="font-semibold text-brand-green-dark hover:text-brand-green"
            >
              Back to Sign In
            </button>
          </p>
        </div>
      </div>
    </section>
  );
}
