import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Briefcase, CheckCircle2, Coffee, GraduationCap, Mail, MapPin, Send, Sparkles, Truck, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { TrainingSensoryPreview } from '@/components/flavor-wheel/TrainingSensoryPreview';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { BARISTA_CAREER } from '@/data/brandStory';
import { DEFAULT_CONTACT } from '@/config/brand';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

const EXPERIENCE_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'home_brewer', label: 'Home Brewer' },
  { value: 'intermediate', label: 'Working Barista' },
  { value: 'advanced', label: 'Café Owner' },
] as const;

const SCHEDULES = [
  { value: 'weekday_morning', label: 'Weekday AM' },
  { value: 'weekday_afternoon', label: 'Weekday PM' },
  { value: 'weekend', label: 'Weekend' },
  { value: 'flexible', label: 'Flexible' },
] as const;

const trainingSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required.').max(255),
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  phone: z.string().trim().min(7, 'Phone number is required.').max(20),
  experience_level: z.string().min(1, 'Please select an experience level.'),
  preferred_schedule: z.string().min(1, 'Please select a preferred schedule.'),
  background: z.string().trim().optional(),
  motivation: z.string().trim().optional(),
});

const expressSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required.').max(255),
  email: z.string().trim().email('Please enter a valid email address.').max(255),
  phone: z.string().trim().min(7, 'Phone number is required.').max(20),
  event_date: z.string().min(1, 'Event date is required.'),
  event_time: z.string().trim().min(1, 'Event time is required.'),
  location: z.string().trim().min(3, 'Event location is required.'),
  guest_count: z.number({ message: 'Enter guest count.' }).int().min(1, 'At least 1 guest is required.'),
  service_type: z.string().min(1, 'Please select a service type.'),
  menu_preferences: z.string().trim().optional(),
  budget_range: z.string().trim().optional(),
  special_requests: z.string().trim().optional(),
});

type TrainingValues = z.infer<typeof trainingSchema>;
type ExpressValues = z.infer<typeof expressSchema>;

function BaristaTrainingForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TrainingValues>({
    resolver: zodResolver(trainingSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      experience_level: 'beginner',
      preferred_schedule: 'weekend',
      background: '',
      motivation: '',
    },
  });

  const exp = watch('experience_level');
  const sched = watch('preferred_schedule');

  const onSubmit = async (values: TrainingValues) => {
    setServerError(null);
    try {
      await postData('/inquiries/barista-training', values);
      setDone(true);
      reset();
    } catch (err) {
      const fieldErrors = validationErrors(err);
      for (const [k, v] of Object.entries(fieldErrors)) {
        if (k in values) setError(k as keyof TrainingValues, { message: v });
      }
      if (Object.keys(fieldErrors).length === 0) setServerError(errorMessage(err));
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-brand-green/30 bg-leaf-50 p-4 sm:rounded-3xl sm:p-10">
        <CheckCircle2 className="size-12 text-brand-green-dark" />
        <h2 className="mt-4 font-display text-3xl font-bold">Training inquiry submitted!</h2>
        <p className="mt-3 text-ink-700">
          We've sent a confirmation email and will reach out with upcoming training batch schedules.
        </p>
        <Button className="mt-6" onClick={() => setDone(false)}>Submit another inquiry</Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-8"
    >
      <div>
        <h2 className="font-display text-2xl font-bold">Barista Training Inquiry</h2>
        <p className="mt-1 text-sm text-ink-500">Hands-on espresso extraction, milk steaming, latte art, and café workflow.</p>
      </div>

      {serverError && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3 sm:gap-5">
        <Field label="Full Name" required error={errors.full_name?.message}>
          {(p) => <Input {...p} {...register('full_name')} placeholder="Maria Santos" />}
        </Field>
        <Field label="Email Address" required error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" />}
        </Field>
        <Field label="Phone Number" required error={errors.phone?.message}>
          {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" />}
        </Field>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-600">Experience Level *</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EXPERIENCE_LEVELS.map((lv) => (
            <button
              key={lv.value}
              type="button"
              onClick={() => setValue('experience_level', lv.value, { shouldValidate: true })}
              className={cn(
                'min-h-8 rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3 sm:text-sm',
                exp === lv.value
                  ? 'border-brand-green-dark bg-brand-green-dark text-white'
                  : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
              )}
            >
              {lv.label}
            </button>
          ))}
        </div>
        {errors.experience_level?.message && (
          <p className="mt-1 text-xs text-red-600">{errors.experience_level.message}</p>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-600">Preferred Schedule *</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCHEDULES.map((sc) => (
            <button
              key={sc.value}
              type="button"
              onClick={() => setValue('preferred_schedule', sc.value, { shouldValidate: true })}
              className={cn(
                'min-h-8 rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3 sm:text-sm',
                sched === sc.value
                  ? 'border-brand-green-dark bg-brand-green-dark text-white'
                  : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
              )}
            >
              {sc.label}
            </button>
          ))}
        </div>
        {errors.preferred_schedule?.message && (
          <p className="mt-1 text-xs text-red-600">{errors.preferred_schedule.message}</p>
        )}
      </div>

      <Field label="Coffee Background" hint="Optional" error={errors.background?.message}>
        {(p) => <Textarea {...p} {...register('background')} placeholder="Any prior brewing or hospitality experience..." className="min-h-24" />}
      </Field>

      <Field label="Goals & Motivation" hint="Optional" error={errors.motivation?.message}>
        {(p) => <Textarea {...p} {...register('motivation')} placeholder="What skills would you like to master?" className="min-h-24" />}
      </Field>

      <Button type="submit" size="lg" loading={isSubmitting} className="w-full sm:w-auto">
        <Send className="size-4" aria-hidden /> Submit Training Inquiry
      </Button>
    </form>
  );
}

function ArbiterExpressForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpressValues>({
    resolver: zodResolver(expressSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      event_date: '',
      event_time: '14:00',
      location: '',
      guest_count: 50,
      service_type: 'mobile_espresso_bar',
      menu_preferences: '',
      budget_range: '',
      special_requests: '',
    },
  });

  const onSubmit = async (values: ExpressValues) => {
    setServerError(null);
    try {
      await postData('/inquiries/arbiter-express', values);
      setDone(true);
      reset();
    } catch (err) {
      const fieldErrors = validationErrors(err);
      for (const [k, v] of Object.entries(fieldErrors)) {
        if (k in values) setError(k as keyof ExpressValues, { message: v });
      }
      if (Object.keys(fieldErrors).length === 0) setServerError(errorMessage(err));
    }
  };

  if (done) {
    return (
      <div className="rounded-2xl border border-brand-green/30 bg-leaf-50 p-4 sm:rounded-3xl sm:p-10">
        <CheckCircle2 className="size-12 text-brand-green-dark" />
        <h2 className="mt-4 font-display text-3xl font-bold">Arbiter Express inquiry received!</h2>
        <p className="mt-3 text-ink-700">
          Thank you for considering our mobile coffee bar for your event. We'll send a custom quote soon.
        </p>
        <Button className="mt-6" onClick={() => setDone(false)}>Book another event</Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-3.5 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-8"
    >
      <div>
        <h2 className="font-display text-2xl font-bold">Arbiter Express — Mobile Coffee Bar</h2>
        <p className="mt-1 text-sm text-ink-500">Bring specialty coffee and baristas to weddings, corporate events, and celebrations.</p>
      </div>

      {serverError && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3 sm:gap-5">
        <Field label="Full Name" required error={errors.full_name?.message}>
          {(p) => <Input {...p} {...register('full_name')} placeholder="Carlos Reyes" />}
        </Field>
        <Field label="Email Address" required error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" />}
        </Field>
        <Field label="Phone Number" required error={errors.phone?.message}>
          {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" />}
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 sm:gap-5">
        <Field label="Event Date" required error={errors.event_date?.message}>
          {(p) => <Input {...p} {...register('event_date')} type="date" />}
        </Field>
        <Field label="Event Time" required error={errors.event_time?.message}>
          {(p) => <Input {...p} {...register('event_time')} type="time" />}
        </Field>
        <Field label="Estimated Guests" required error={errors.guest_count?.message}>
          {(p) => <Input {...p} {...register('guest_count', { valueAsNumber: true })} type="number" min={1} />}
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        <Field label="Event Location" required error={errors.location?.message}>
          {(p) => <Input {...p} {...register('location')} placeholder="Bongabong / Oriental Mindoro venue" />}
        </Field>
        <Field label="Service Type" required error={errors.service_type?.message}>
          {(p) => (
            <Select {...p} {...register('service_type')}>
              <option value="mobile_espresso_bar">Mobile Espresso Bar</option>
              <option value="cold_brew_station">Cold Brew & Iced Coffee Cart</option>
              <option value="full_cafe_catering">Full Coffee & Pastry Catering</option>
              <option value="private_tasting">Private Coffee Tasting</option>
            </Select>
          )}
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-5">
        <Field label="Menu Preferences" hint="Optional" error={errors.menu_preferences?.message}>
          {(p) => <Input {...p} {...register('menu_preferences')} placeholder="Iced Spanish Latte, Matcha, Americano..." />}
        </Field>
        <Field label="Budget Range" hint="Optional" error={errors.budget_range?.message}>
          {(p) => <Input {...p} {...register('budget_range')} placeholder="e.g. ₱10,000 – ₱25,000" />}
        </Field>
      </div>

      <Field label="Special Requests" hint="Optional" error={errors.special_requests?.message}>
        {(p) => <Textarea {...p} {...register('special_requests')} placeholder="Custom cup sleeves, dairy-free milk options, setup notes..." className="min-h-24" />}
      </Field>

      <Button type="submit" size="lg" loading={isSubmitting} className="w-full sm:w-auto">
        <Send className="size-4" aria-hidden /> Request Event Quote
      </Button>
    </form>
  );
}

export default function InquiriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: 'training' | 'express' | 'careers' =
    rawTab === 'express' ? 'express' : rawTab === 'careers' ? 'careers' : 'training';

  const setTab = (next: 'training' | 'express' | 'careers') => {
    setSearchParams({ tab: next }, { replace: true });
  };

  return (
    <>
      <Seo
        title="Training, Express & Careers"
        description="Apply for Arbiter Coffee Shop's Barista Training, book Arbiter Express mobile coffee bar, or view barista career opportunities in Bongabong, Oriental Mindoro."
        path="/inquiries"
      />

      <PageHero
        eyebrow="Workshops, Mobile Bar & Careers"
        title="Training, Express & Careers"
        description="Learn specialty coffee craft with our baristas, book Arbiter Express for your event, or join the team behind the bar."
      >
        <div className="mt-4 inline-flex w-full rounded-full bg-white/15 p-1 backdrop-blur sm:mt-8 sm:w-auto" role="tablist" aria-label="Inquiry type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'training'}
            onClick={() => setTab('training')}
            className={cn(
              'inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-none sm:gap-2 sm:px-5 sm:text-sm',
              tab === 'training' ? 'bg-white text-brand-green-dark shadow-soft' : 'text-white/85 hover:text-white',
            )}
          >
            <GraduationCap className="size-3.5 sm:size-4" aria-hidden /> <span className="sm:hidden">Training</span><span className="hidden sm:inline">Barista Training</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'express'}
            onClick={() => setTab('express')}
            className={cn(
              'inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-none sm:gap-2 sm:px-5 sm:text-sm',
              tab === 'express' ? 'bg-white text-brand-green-dark shadow-soft' : 'text-white/85 hover:text-white',
            )}
          >
            <Truck className="size-3.5 sm:size-4" aria-hidden /> <span className="sm:hidden">Express</span><span className="hidden sm:inline">Arbiter Express</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'careers'}
            onClick={() => setTab('careers')}
            className={cn(
              'inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:flex-none sm:gap-2 sm:px-5 sm:text-sm',
              tab === 'careers' ? 'bg-white text-brand-green-dark shadow-soft' : 'text-white/85 hover:text-white',
            )}
          >
            <Briefcase className="size-3.5 sm:size-4" aria-hidden /> <span className="sm:hidden">Careers</span><span className="hidden sm:inline">Join Our Team</span>
          </button>
        </div>
      </PageHero>

      <section className="section pt-5 sm:pt-12">
        <div className="container-page max-w-4xl space-y-5">
          {tab === 'careers' ? (
            <div className="space-y-4 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:space-y-6 sm:rounded-3xl sm:p-8">
              <div className="border-b border-ink-100 pb-4">
                <p className="eyebrow">Careers · Now Hiring</p>
                <h2 className="mt-1 font-display text-2xl font-bold text-brand-black sm:text-3xl">
                  {BARISTA_CAREER.title}
                </h2>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-brand-green-dark sm:text-sm">
                  <MapPin className="size-3.5" aria-hidden /> {BARISTA_CAREER.location}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-ink-600">{BARISTA_CAREER.summary}</p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-brand-black">Responsibilities</h3>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-600 sm:text-sm">
                    {BARISTA_CAREER.responsibilities.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-brand-black">Requirements</h3>
                  <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-ink-600 sm:text-sm">
                    {BARISTA_CAREER.requirements.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-green" aria-hidden />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 border-t border-ink-100 pt-4">
                <a
                  href={`mailto:${DEFAULT_CONTACT.email}?subject=${encodeURIComponent('Barista Application — Arbiter Coffee Shop')}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand-green-dark px-5 text-sm font-semibold text-white shadow-soft transition-colors hover:bg-brand-green"
                >
                  <Mail className="size-4" aria-hidden /> Email Your Resume
                </a>
                <ButtonLink to="/contact" variant="outline" size="md">
                  Message Us on Contact Page
                </ButtonLink>
              </div>
            </div>
          ) : (
            <>
              {/* Quick Highlights Strip */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {(tab === 'training'
                  ? [
                      { Icon: Coffee, title: 'Hands-on Bar Time', sub: 'Espresso, steaming & pour-over' },
                      { Icon: Users, title: 'Small Batches', sub: 'Guided coaching with baristas' },
                      { Icon: Sparkles, title: 'Certificate Ready', sub: 'Café workflow fundamentals' },
                    ]
                  : [
                      { Icon: Truck, title: 'Full Mobile Setup', sub: 'We bring the bar to your venue' },
                      { Icon: Coffee, title: 'Custom Drink Menu', sub: 'Hot, iced & non-coffee picks' },
                      { Icon: Users, title: 'Any Event Size', sub: 'Weddings, corporate & parties' },
                    ]
                ).map(({ Icon, title, sub }) => (
                  <div key={title} className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-brand-black">{title}</p>
                      <p className="text-xs text-ink-500">{sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              {tab === 'training' ? (
                <>
                  <TrainingSensoryPreview />
                  <BaristaTrainingForm />
                </>
              ) : (
                <ArbiterExpressForm />
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
