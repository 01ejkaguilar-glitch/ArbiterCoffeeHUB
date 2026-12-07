import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { errorMessage, postData } from '@/lib/api';

const schema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

type Values = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const onSubmit = async (values: Values) => {
    setServerError(null);
    try {
      await postData('/auth/forgot-password', values);
      setSent(true);
    } catch (err) {
      setServerError(errorMessage(err));
    }
  };

  return (
    <section className="flex min-h-[85dvh] items-center justify-center bg-ink-50 pt-28 pb-20">
      <Seo title="Forgot Password" path="/forgot-password" />
      <div className="container-page max-w-md">
        <div className="rounded-3xl border border-ink-100 bg-white p-7 shadow-soft sm:p-9">
          <div className="mb-6 flex flex-col items-center text-center">
            <Logo showText={false} />
            <h1 className="mt-4 font-display text-3xl font-bold">Reset password</h1>
            <p className="mt-1.5 text-sm text-ink-500">
              Enter your account email and we'll send a reset link.
            </p>
          </div>

          {sent ? (
            <div className="rounded-2xl bg-leaf-50 p-5 text-center">
              <CheckCircle2 className="mx-auto size-10 text-brand-green-dark" />
              <p className="mt-3 font-semibold text-brand-black">Check your inbox</p>
              <p className="mt-1 text-sm text-ink-700">
                If an account with that email exists, a password reset link has been sent.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              {serverError && (
                <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{serverError}</div>
              )}
              <Field label="Email Address" required error={errors.email?.message}>
                {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
              </Field>
              <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
                <Mail className="size-4" aria-hidden /> Send Reset Link
              </Button>
            </form>
          )}

          <div className="mt-6 text-center">
            <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-green-dark hover:text-brand-green">
              <ArrowLeft className="size-4" aria-hidden /> Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
