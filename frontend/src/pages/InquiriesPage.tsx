import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, GraduationCap, Send, Truck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { errorMessage, postData, validationErrors } from '@/lib/api';
import { cn } from '@/lib/utils';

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
      <div className="rounded-3xl border border-brand-green/30 bg-leaf-50 p-8 sm:p-10">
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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
      <div>
        <h2 className="font-display text-2xl font-bold">Barista Training Inquiry</h2>
        <p className="mt-1 text-sm text-ink-500">Hands-on espresso extraction, milk steaming, latte art, and café workflow.</p>
      </div>

      {serverError && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{serverError}</div>}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full Name" required error={errors.full_name?.message}>
          {(p) => <Input {...p} {...register('full_name')} placeholder="Maria Santos" />}
        </Field>
        <Field label="Email Address" required error={errors.email?.message}>
          {(p) => <Input {...p} {...register('email')} type="email" placeholder="you@example.com" />}
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Phone Number" required error={errors.phone?.message}>
          {(p) => <Input {...p} {...register('phone')} type="tel" placeholder="0977 278 8903" />}
        </Field>
        <Field label="Experience Level" required error={errors.experience_level?.message}>
          {(p) => (
            <Select {...p} {...register('experience_level')}>
              <option value="beginner">Beginner (No experience)</option>
              <option value="home_brewer">Home Brewer</option>
              <option value="intermediate">Working Barista</option>
              <option value="advanced">Advanced / Café Owner</option>
            </Select>
          )}
        </Field>
        <Field label="Preferred Schedule" required error={errors.preferred_schedule?.message}>
          {(p) => (
            <Select {...p} {...register('preferred_schedule')}>
              <option value="weekday_morning">Weekday Morning</option>
              <option value="weekday_afternoon">Weekday Afternoon</option>
              <option value="weekend">Weekend</option>
              <option value="flexible">Flexible</option>
            </Select>
          )}
        </Field>
      </div>

      <Field label="Coffee Background" hint="Optional" error={errors.background?.message}>
        {(p) => <Textarea {...p} {...register('background')} placeholder="Any prior brewing or hospitality experience..." className="min-h-24" />}
      </Field>

      <Field label="Goals & Motivation" hint="Optional" error={errors.motivation?.message}>
        {(p) => <Textarea {...p} {...register('motivation')} placeholder="What skills would you like to master?" className="min-h-24" />}
      </Field>

      <Button type="submit" size="lg" loading={isSubmitting}>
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
      <div className="rounded-3xl border border-brand-green/30 bg-leaf-50 p-8 sm:p-10">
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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
      <div>
        <h2 className="font-display text-2xl font-bold">Arbiter Express — Mobile Coffee Bar</h2>
        <p className="mt-1 text-sm text-ink-500">Bring specialty coffee and baristas to weddings, corporate events, and celebrations.</p>
      </div>

      {serverError && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{serverError}</div>}

      <div className="grid gap-5 sm:grid-cols-3">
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

      <div className="grid gap-5 sm:grid-cols-3">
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

      <div className="grid gap-5 sm:grid-cols-2">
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

      <div className="grid gap-5 sm:grid-cols-2">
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

      <Button type="submit" size="lg" loading={isSubmitting}>
        <Send className="size-4" aria-hidden /> Request Event Quote
      </Button>
    </form>
  );
}

export default function InquiriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'express' ? 'express' : 'training';

  const setTab = (next: 'training' | 'express') => {
    setSearchParams({ tab: next }, { replace: true });
  };

  return (
    <>
      <Seo
        title="Training & Events"
        description="Apply for Arbiter Coffee Shop's Barista Training or book Arbiter Express mobile coffee bar for your event in Oriental Mindoro."
        path="/inquiries"
      />

      <PageHero
        eyebrow="Workshops & Mobile Bar"
        title="Training & Arbiter Express"
        description="Learn specialty coffee craft with our baristas or bring the Arbiter experience straight to your event."
      >
        <div className="mt-8 inline-flex rounded-full bg-white/15 p-1 backdrop-blur" role="tablist" aria-label="Inquiry type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'training'}
            onClick={() => setTab('training')}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors',
              tab === 'training' ? 'bg-white text-brand-green-dark shadow-soft' : 'text-white/85 hover:text-white',
            )}
          >
            <GraduationCap className="size-4" aria-hidden /> Barista Training
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'express'}
            onClick={() => setTab('express')}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors',
              tab === 'express' ? 'bg-white text-brand-green-dark shadow-soft' : 'text-white/85 hover:text-white',
            )}
          >
            <Truck className="size-4" aria-hidden /> Arbiter Express
          </button>
        </div>
      </PageHero>

      <section className="section">
        <div className="container-page max-w-4xl">
          {tab === 'training' ? <BaristaTrainingForm /> : <ArbiterExpressForm />}
        </div>
      </section>
    </>
  );
}
