import { BookOpen } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { CompanyGuideContent } from '@/components/staff/CompanyGuideContent';

export default function CompanyGuidePage() {
  return (
    <div className="container-page max-w-6xl space-y-4 py-4 sm:space-y-6 sm:py-6">
      <Seo title="Company Guide & Bar SOP" path="/staff/guide" />

      <header className="relative overflow-hidden rounded-2xl border border-white/10 bg-linear-to-br from-brand-green-dark via-[#0a3c20] to-brand-black p-4 shadow-soft sm:rounded-3xl sm:p-7">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-20 size-60 rounded-full bg-brand-green/20 blur-3xl"
        />
        <div className="relative flex items-start gap-3 sm:items-center sm:gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-emerald-200 ring-1 ring-white/15 sm:size-13">
            <BookOpen className="size-5.5 sm:size-6" aria-hidden />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200/80 sm:text-xs">
              Team Handbook · Always Accessible
            </p>
            <h1 className="mt-0.5 font-display text-xl font-bold text-white sm:text-3xl">
              Company Guide &amp; Bar SOP
            </h1>
            <p className="mt-1 text-xs text-white/75 sm:text-sm">
              Daily shift reminders, official bar standards, sensory reference, and role expectations — available on or off duty.
            </p>
          </div>
        </div>
      </header>

      <CompanyGuideContent variant="page" />
    </div>
  );
}
