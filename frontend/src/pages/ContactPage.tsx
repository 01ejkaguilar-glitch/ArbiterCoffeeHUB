import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, Mail, MapPin, Phone, Send, Star } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { SocialLinks } from '@/components/SocialLinks';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { useContactInfo } from '@/lib/queries';
import { DEFAULT_CONTACT, formatAddress, mapsDirectionsUrl, toTelHref } from '@/config/brand';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

const PH_PHONE_REGEX = /^(\+63|0)[0-9]{10}$/;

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
      <div className="rounded-3xl border border-brand-green/30 bg-leaf-50 p-6 sm:p-8">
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
    <form onSubmit={handleSubmit} className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
      <h3 className="font-display text-xl font-bold">Quick Feedback</h3>
      <p className="mt-1 text-sm text-ink-500">How was your recent visit or order?</p>

      <div className="mt-4 flex items-center gap-1.5" role="group" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => setRating(star)}
            aria-label={`Rate ${star} out of 5`}
            aria-pressed={rating === star}
            className="flex size-11 items-center justify-center rounded-full transition-transform hover:scale-110"
          >
            <Star
              className={cn(
                'size-6 transition-colors',
                star <= rating ? 'fill-brand-green text-brand-green' : 'text-ink-300',
              )}
            />
          </button>
        ))}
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

      <section className="section">
        <div className="container-page grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {submitted ? (
              <div className="rounded-3xl border border-brand-green/30 bg-leaf-50 p-8 sm:p-10">
                <CheckCircle2 className="size-12 text-brand-green-dark" aria-hidden />
                <h2 className="mt-4 font-display text-3xl font-bold text-brand-black">Message received!</h2>
                <p className="mt-3 text-ink-700">
                  Thank you for reaching out to Arbiter Coffee Shop. Our team will get back to you shortly.
                </p>
                <Button className="mt-6" onClick={() => setSubmitted(false)}>
                  Send another message
                </Button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmit)}
                noValidate
                className="space-y-5 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8"
              >
                <div>
                  <h2 className="font-display text-2xl font-bold">Send us a message</h2>
                  <p className="mt-1 text-sm text-ink-500">We reply during shop hours (Tuesday–Sunday, 9AM–9PM).</p>
                </div>

                {serverError && (
                  <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {serverError}
                  </div>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Your Name" required error={errors.name?.message}>
                    {(p) => <Input {...p} {...register('name')} placeholder="Juan Dela Cruz" autoComplete="name" />}
                  </Field>
                  <Field label="Email Address" required error={errors.email?.message}>
                    {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" autoComplete="email" />}
                  </Field>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Mobile Number" hint="Optional (e.g. 09772788903)" error={errors.phone?.message}>
                    {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" autoComplete="tel" />}
                  </Field>
                  <Field label="Topic" required error={errors.inquiry_type?.message}>
                    {(p) => (
                      <Select {...p} {...register('inquiry_type')}>
                        <option value="general">General Question</option>
                        <option value="catering">Events & Catering</option>
                        <option value="training">Barista Training</option>
                        <option value="feedback">Feedback</option>
                      </Select>
                    )}
                  </Field>
                </div>

                <Field label="Subject" hint="Optional (min 5 characters if provided)" error={errors.subject?.message}>
                  {(p) => <Input {...p} {...register('subject')} placeholder="Delivery inquiry or question" />}
                </Field>

                <Field label="Message" required error={errors.message?.message}>
                  {(p) => <Textarea {...p} {...register('message')} placeholder="How can we help you today?" />}
                </Field>

                <Button type="submit" size="lg" loading={isSubmitting} className="w-full sm:w-auto">
                  <Send className="size-4" aria-hidden /> Send Message
                </Button>
              </form>
            )}
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl bg-brand-black p-6 text-white shadow-soft sm:p-8">
              <h2 className="font-display text-2xl font-bold">Direct Contact</h2>
              <ul className="mt-6 space-y-4 text-sm text-white/80">
                <li>
                  <a href={mapsDirectionsUrl(contact.map_coordinates)} target="_blank" rel="noopener noreferrer" className="flex gap-3 hover:text-white">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-brand-green" aria-hidden />
                    <span>{formatAddress(contact.address)}</span>
                  </a>
                </li>
                <li>
                  <a href={toTelHref(contact.phone)} className="flex items-center gap-3 hover:text-white">
                    <Phone className="size-5 shrink-0 text-brand-green" aria-hidden />
                    {contact.phone}
                  </a>
                </li>
                <li>
                  <a href={`mailto:${contact.email}`} className="flex items-center gap-3 break-all hover:text-white">
                    <Mail className="size-5 shrink-0 text-brand-green" aria-hidden />
                    {contact.email}
                  </a>
                </li>
              </ul>
              <div className="mt-6 border-t border-white/10 pt-6">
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
