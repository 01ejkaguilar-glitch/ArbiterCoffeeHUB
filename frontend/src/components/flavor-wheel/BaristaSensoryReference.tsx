import { useState } from 'react';
import { AlertTriangle, Maximize2, MessageSquareQuote, Sparkles, Wrench } from 'lucide-react';
import { FlavorWheelSvg } from './FlavorWheelSvg';
import { FlavorWheelModal } from './FlavorWheelModal';
import {
  BARISTA_DEFECT_DIAGNOSTICS,
  BARISTA_GUEST_SCRIPT,
  FLAVOR_ATTRIBUTION,
  getDescriptorColor,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

export function BaristaSensoryReference() {
  // Baristas default to Full 9-Family Sensory Mode for QC & dialing-in study
  const [showAllFamilies, setShowAllFamilies] = useState(true);
  const [expandedModal, setExpandedModal] = useState(false);
  const [selection, setSelection] = useState<FlavorSelection | null>(null);

  const activeFamily = selection ? getFlavorFamily(selection.familyId) : undefined;
  const activeSub = selection?.subfamilyId
    ? getFlavorSubfamily(selection.subfamilyId)?.subfamily
    : undefined;

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 sm:rounded-3xl sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-brand-green/20 text-brand-green">
            <Sparkles className="size-4.5" aria-hidden />
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-white sm:text-2xl">
              Sensory Cupping &amp; Flavor Reference
            </h2>
            <p className="text-xs text-white/60">
              Full 9-family barista study guide — spot cup notes, diagnose extraction issues, and guide guests.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full border border-white/15 bg-brand-black/60 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setShowAllFamilies(false);
                if (activeFamily?.tier === 'extended') setSelection(null);
              }}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                !showAllFamilies ? 'bg-brand-green text-white' : 'text-white/65 hover:text-white',
              )}
            >
              Specialty (6)
            </button>
            <button
              type="button"
              onClick={() => setShowAllFamilies(true)}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                showAllFamilies ? 'bg-brand-green text-white' : 'text-white/65 hover:text-white',
              )}
            >
              Full Study (9)
            </button>
          </div>
          <button
            type="button"
            onClick={() => setExpandedModal(true)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-brand-black/60 px-2.5 text-[11px] font-semibold text-white/85 hover:border-brand-green hover:text-white"
          >
            <Maximize2 className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Full Wheel</span>
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Interactive Wheel */}
        <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-brand-black/60 p-4 lg:col-span-5">
          <FlavorWheelSvg
            theme="dark"
            showAllFamilies={showAllFamilies}
            mode="filter"
            activeSelection={selection}
            onSelect={setSelection}
            sizeClassName="max-w-72.5"
          />

          <div className="mt-3 w-full rounded-xl border border-white/10 bg-white/5 p-3">
            {activeFamily ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="size-2.5 rounded-full ring-1 ring-white/25"
                    style={{
                      backgroundColor: selection?.descriptor
                        ? getDescriptorColor(selection.descriptor, activeSub?.color ?? activeFamily.color)
                        : activeSub?.color ?? activeFamily.color,
                    }}
                    aria-hidden
                  />
                  <p className="font-display text-sm font-bold text-white">
                    {selection?.descriptor
                      ? `${activeFamily.label} · ${selection.descriptor}`
                      : activeSub
                        ? `${activeFamily.label} · ${activeSub.label}`
                        : activeFamily.label}
                  </p>
                  {activeSub?.isCaution && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      <AlertTriangle className="size-2.5" aria-hidden /> QC Check
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-white/75">
                  {activeSub ? activeSub.summary : activeFamily.description}
                </p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {(activeSub
                    ? activeSub.descriptors
                    : activeFamily.subfamilies.flatMap((s) => s.descriptors)
                  ).map((desc) => (
                    <span
                      key={desc.label}
                      className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/85"
                    >
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: desc.color }}
                        aria-hidden
                      />
                      {desc.label}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-center text-xs text-white/60">
                Tap any slice on the wheel to review its cupping profile and specific descriptors.
              </p>
            )}
          </div>
          <p className="mt-2 text-center text-[10px] text-white/45">{FLAVOR_ATTRIBUTION}</p>
        </div>

        {/* Dialing-in Diagnostics + Guest Script */}
        <div className="space-y-4 lg:col-span-7">
          <div>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Wrench className="size-3.5" aria-hidden />
              Dialing-In &amp; Defect Diagnostics
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {BARISTA_DEFECT_DIAGNOSTICS.map((item) => (
                <article
                  key={item.note}
                  className="rounded-2xl border border-amber-300/20 bg-brand-black/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-xs font-bold text-amber-200">{item.note}</p>
                    <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-medium text-white/60">
                      {item.family}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-white/65">
                    <strong className="text-white/85">Cause:</strong> {item.cause}
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-emerald-300/90">
                    <strong className="text-emerald-200">Fix:</strong> {item.fix}
                  </p>
                </article>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-brand-green/25 bg-brand-green/10 p-3.5 sm:p-4">
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
              <MessageSquareQuote className="size-3.5" aria-hidden />
              Explaining Today&apos;s Origin to Guests
            </h3>
            <div className="space-y-2">
              {BARISTA_GUEST_SCRIPT.map((row) => (
                <div
                  key={row.step}
                  className="flex flex-col gap-1 rounded-xl border border-white/10 bg-brand-black/50 p-2.5 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="w-fit shrink-0 rounded-full bg-brand-green-dark px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    {row.step}
                  </span>
                  <p className="text-xs leading-relaxed text-white/80 italic">{row.prompt}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <FlavorWheelModal
        open={expandedModal}
        onClose={() => setExpandedModal(false)}
        activeSelection={selection}
        onSelect={setSelection}
        initialShowAll={true}
      />
    </div>
  );
}
