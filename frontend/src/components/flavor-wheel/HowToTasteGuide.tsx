import { useState } from 'react';
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, Droplets } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { FLAVOR_ATTRIBUTION, HOW_TO_TASTE_STEPS, PROCESS_FLAVOR_GUIDE } from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

export function HowToTasteGuide({ className }: { className?: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-label="How to Taste Like an Arbiter"
      className={cn(
        'overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-ink-50/70 sm:px-6 sm:py-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20">
            <BookOpen className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-brand-black sm:text-base">
              How to Taste Like an Arbiter
            </p>
            <p className="truncate text-[11px] text-ink-500 sm:text-xs">
              3-step center-out flavor wheel guide · How Washed, Honey &amp; Natural processing shape the cup
            </p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ink-200 bg-ink-50 px-3 py-1 text-[11px] font-semibold text-ink-700">
          {expanded ? (
            <>
              Hide <ChevronUp className="size-3.5" aria-hidden />
            </>
          ) : (
            <>
              Read Guide <ChevronDown className="size-3.5" aria-hidden />
            </>
          )}
        </span>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-ink-100 bg-ink-50/50 p-4 sm:p-6">
          {/* 3-Step Center-Out Method */}
          <div className="grid gap-3 md:grid-cols-3">
            {HOW_TO_TASTE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-xs sm:p-4"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-green-dark text-xs font-bold text-white tabular-nums">
                    {item.step}
                  </span>
                  <h3 className="font-display text-sm font-bold text-brand-black sm:text-base">
                    {item.title}
                  </h3>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-ink-600">{item.description}</p>
              </div>
            ))}
          </div>

          {/* Process Comparison Strip */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-500">
              <Droplets className="size-3.5 text-brand-green-dark" aria-hidden />
              How Processing Shifts the Wheel
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {PROCESS_FLAVOR_GUIDE.map((proc) => (
                <div
                  key={proc.name}
                  className="rounded-2xl border border-brand-green/15 bg-leaf-50/60 p-3 sm:p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-display text-sm font-bold text-brand-black">{proc.name}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark ring-1 ring-brand-green/20">
                      {proc.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-brand-green-dark">{proc.families}</p>
                  <p className="mt-1 text-xs leading-snug text-ink-600">{proc.summary}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start justify-between gap-2.5 border-t border-ink-200/70 pt-3 sm:flex-row sm:items-center">
            <p className="text-[11px] text-ink-500">
              {FLAVOR_ATTRIBUTION}. Want hands-on sensory cupping practice?
            </p>
            <ButtonLink to="/inquiries?tab=training" variant="outline" size="sm">
              Explore Barista Training <ArrowRight className="size-3.5" aria-hidden />
            </ButtonLink>
          </div>
        </div>
      )}
    </section>
  );
}
