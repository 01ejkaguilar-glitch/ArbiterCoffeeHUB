import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Mail, MapPin, Phone, Send, Star } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { SocialLinks } from '@/components/SocialLinks';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Field';
import { useContactInfo } from '@/lib/queries';
import { DEFAULT_CONTACT, formatAddress, mapsDirectionsUrl, toTelHref } from '@/config/brand';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

const PH_PHONE_REGEX = /^(\+63|0)[0-9]{10}$/;

const TOPICS: Array<{ id: 'general' | 'catering' | 'training' | 'feedback'; label: string }> = [
  { id: 'general', label: 'General' },
  { id: 'catering', label: 'Catering' },
  { id: 'training', label: 'Training' },
  { id: 'feedback', label: 'Feedback' },
];

const contactSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(255),
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .refine((v) => v === '' || PH_PHONE_REGEX.test(v), 'Enter a valid Philippine mobile number (e.g. 09772788903).'),
  inquiry_type: z.enum(['general', 'catering', 'training', 'feedback']),
  subject: z
    .string()
    .trim()
    .refine((v) => v === '' || (v.length >= 5 && v.length <= 255), 'Subject must be between 5 and 255 characters.'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(2000),
});

type ContactFormValues = z.infer<typeof contactSchema>;

function QuickFeedbackCard() {
  const [rating, setRating] = useState<number>(0);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rating && !message.trim()) {
      setError('Please pick a star rating or write a quick note.');
      return;
    }
    setSubmitting(true);
    try {
      await postData('/feedback', {
        type: 'general',
        ...(rating ? { rating } : {}),
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-2xl border border-brand-green/30 bg-leaf-50 p-4 sm:rounded-3xl sm:p-8">
        <div className="flex items-center gap-3 text-brand-green-dark">
          <CheckCircle2 className="size-6 shrink-0" />
          <h3 className="font-display text-xl font-bold">Thank you for your feedback!</h3>
        </div>
        <p className="mt-2 text-sm text-ink-700">We read every note to keep improving your next cup.</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => {
            setRating(0);
            setMessage('');
            setSent(false);
          }}
        >
          Send more feedback
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-8">
      <h3 className="font-display text-lg font-bold sm:text-xl">Quick Feedback</h3>
      <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">How was your recent visit or order?</p>

      <div className="mt-3 flex items-center gap-0.5 sm:mt-4 sm:gap-1" role="group" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            aria-label={`Rate ${star} out of 5`}
            aria-pressed={rating === star}
            className="flex size-9 items-center justify-center rounded-full transition-transform hover:scale-110 active:scale-95 sm:size-11"
          >
            <Star
              className={cn(
                'size-6 transition-colors sm:size-7',
                star <= rating ? 'fill-amber-400 text-amber-400' : 'text-ink-300',
              )}
            />
          </button>
        ))}
        {rating > 0 && (
          <span className="ml-2 text-xs font-semibold text-ink-500 tabular-nums">{rating}/5</span>
        )}
      </div>

      <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Tell us what you loved or what we can do better..."
        aria-label="Feedback details"
        className="mt-4 min-h-24"
      />

      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>
      )}

      <Button type="submit" variant="secondary" size="md" loading={submitting} className="mt-4 w-full">
        Submit Feedback
      </Button>
    </form>
  );
}

export default function ContactPage() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      inquiry_type: 'general',
      subject: '',
      message: '',
    },
  });

  const activeTopic = watch('inquiry_type');

  const onSubmit = async (values: ContactFormValues) => {
    setServerError(null);
    const payload = {
      name: values.name,
      email: values.email,
      inquiry_type: values.inquiry_type,
      message: values.message,
      ...(values.phone ? { phone: values.phone } : {}),
      ...(values.subject ? { subject: values.subject } : {}),
    };

    try {
      await postData('/contact', payload);
      setSubmitted(true);
      reset();
    } catch (err) {
      const fieldErrors = validationErrors(err);
      for (const [field, msg] of Object.entries(fieldErrors)) {
        if (field in values) {
          setError(field as keyof ContactFormValues, { message: msg });
        }
      }
      if (Object.keys(fieldErrors).length === 0) {
        setServerError(errorMessage(err));
      }
    }
  };

  return (
    <>
      <Seo
        title="Contact Us"
        description="Get in touch with Arbiter Coffee Shop in Bongabong, Oriental Mindoro — questions, catering, barista training, or feedback."
        path="/contact"
      />

      <PageHero
        eyebrow="Get in Touch"
        title="Let's talk coffee"
        description="Have a question about our beans, delivery area, or upcoming workshops? Drop us a line."
      />

      <section className="section pt-5 sm:pt-12">
        <div className="container-page grid gap-4 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            {submitted ? (
              <div className="rounded-2xl border border-brand-green/30 bg-leaf-50 p-4 sm:rounded-3xl sm:p-10">
                <CheckCircle2 className="size-10 text-brand-green-dark sm:size-12" aria-hidden />
                <h2 className="mt-3 font-display text-2xl font-bold text-brand-black sm:mt-4 sm:text-3xl">Message received!</h2>
                <p className="mt-2 text-sm text-ink-700 sm:mt-3 sm:text-base">
                  Thank you for reaching out to Arbiter Coffee Shop. Our team will get back to you shortly.
                </p>
                <Button className="mt-4 sm:mt-6" onClick={() => setSubmitted(false)}>
                  Send another message
                </Button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-8"
              >
                <div>
                  <h2 className="font-display text-xl font-bold sm:text-2xl">Send us a message</h2>
                  <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">We reply during shop hours (Tuesday–Sunday, 9AM–9PM).</p>
                </div>

                {serverError && (
                  <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 sm:px-4 sm:py-3 sm:text-sm">
                    {serverError}
                  </div>
                )}

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-600 sm:mb-2">Topic</p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
                    {TOPICS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setValue('inquiry_type', t.id, { shouldValidate: true })}
                        className={cn(
                          'min-h-8 rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3 sm:text-sm',
                          activeTopic === t.id
                            ? 'border-brand-green-dark bg-brand-green-dark text-white'
                            : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
                  <Field label="Your Name" required error={errors.name?.message}>
                    {(p) => <Input {...p} {...register('name')} placeholder="Juan Dela Cruz" autoComplete="name" />}
                  </Field>
                  <Field label="Email Address" required error={errors.email?.message}>
                    {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
                  <Field label="Mobile Number" hint="Optional (e.g. 09772788903)" error={errors.phone?.message}>
                    {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" autoComplete="tel" />}
                  </Field>
                  <Field label="Subject" hint="Optional (min 5 chars)" error={errors.subject?.message}>
                    {(p) => <Input {...p} {...register('subject')} placeholder="Delivery inquiry or question" />}
                  </Field>
                </div>

                <Field label="Message" required error={errors.message?.message}>
                  {(p) => <Textarea {...p} {...register('message')} placeholder="How can we help you today?" />}
                </Field>

                <Button type="submit" size="lg" loading={isSubmitting} className="w-full sm:w-auto">
                  <Send className="size-4" aria-hidden /> Send Message
                </Button>
              </form>
            )}
          </div>

          <div className="space-y-3.5 lg:col-span-5 lg:space-y-6">
            <div className="rounded-2xl bg-linear-to-br from-brand-black to-[#0d2417] p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-8">
              <h2 className="font-display text-xl font-bold sm:text-2xl">Direct Contact</h2>
              <ul className="mt-3.5 space-y-2 text-xs text-white/85 sm:mt-5 sm:space-y-3 sm:text-sm">
                <li>
                  <a
                    href={mapsDirectionsUrl(contact.map_coordinates)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex gap-3 rounded-xl bg-white/6 p-3 transition-colors hover:bg-white/12"
                  >
                    <MapPin className="mt-0.5 size-5 shrink-0 text-emerald-300" aria-hidden />
                    <span>{formatAddress(contact.address)}</span>
                  </a>
                </li>
                <li>
                  <a
                    href={toTelHref(contact.phone)}
                    className="flex items-center gap-3 rounded-xl bg-white/6 p-3 transition-colors hover:bg-white/12"
                  >
                    <Phone className="size-5 shrink-0 text-emerald-300" aria-hidden />
                    {contact.phone}
                  </a>
                </li>
                <li>
                  <a
                    href={`mailto:${contact.email}`}
                    className="flex items-center gap-3 rounded-xl bg-white/6 p-3 break-all transition-colors hover:bg-white/12"
                  >
                    <Mail className="size-5 shrink-0 text-emerald-300" aria-hidden />
                    {contact.email}
                  </a>
                </li>
              </ul>
              <div className="mt-6 border-t border-white/10 pt-5">
                <SocialLinks social={contact.social_media} />
              </div>
            </div>

            <QuickFeedbackCard />
          </div>
        </div>
      </section>
    </>
  );
}
