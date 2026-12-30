import { useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, Sparkles } from 'lucide-react';
import { FlavorWheelSvg } from './FlavorWheelSvg';
import { FlavorWheelModal } from './FlavorWheelModal';
import {
  FLAVOR_ATTRIBUTION,
  getDescriptorColor,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

export function TrainingSensoryPreview() {
  const [expanded, setExpanded] = useState(true);
  const [expandedModal, setExpandedModal] = useState(false);
  const [showAllFamilies, setShowAllFamilies] = useState(false);
  const [selection, setSelection] = useState<FlavorSelection | null>({ familyId: 'fruity' });

  const activeFamily = selection ? getFlavorFamily(selection.familyId) : undefined;
  const activeSub = selection?.subfamilyId
    ? getFlavorSubfamily(selection.subfamilyId)?.subfamily
    : undefined;

  return (
    <section
      aria-label="Sensory Skills You'll Learn"
      className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark ring-1 ring-brand-green/20">
            <Sparkles className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">
              Sensory Skills You&apos;ll Learn
            </h2>
            <p className="truncate text-[11px] text-ink-500 sm:text-xs">
              Preview our interactive cupping curriculum — calibrate your palate from specialty notes to QC defects.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-ink-200 bg-ink-50 px-3 text-xs font-semibold text-ink-700 hover:bg-leaf-50"
        >
          {expanded ? (
            <>
              Hide <ChevronUp className="size-3.5" />
            </>
          ) : (
            <>
              Preview Wheel <ChevronDown className="size-3.5" />
            </>
          )}
        </button>
      </div>

      {expanded && (
        <div className="grid gap-5 border-t border-ink-100 bg-ink-50/50 p-4 sm:p-6 md:grid-cols-12 md:items-center">
          <div className="flex flex-col items-center md:col-span-5">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5">
              <div className="inline-flex rounded-full border border-ink-200 bg-white p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setShowAllFamilies(false);
                    if (activeFamily?.tier === 'extended') setSelection({ familyId: 'fruity' });
                  }}
                  className={cn(
                    'rounded-full px-2.5 py-1 transition-colors',
                    !showAllFamilies ? 'bg-brand-green-dark text-white' : 'text-ink-600 hover:text-brand-black',
                  )}
                >
                  Specialty (6)
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllFamilies(true)}
                  className={cn(
                    'rounded-full px-2.5 py-1 transition-colors',
                    showAllFamilies ? 'bg-brand-green-dark text-white' : 'text-ink-600 hover:text-brand-black',
                  )}
                >
                  Full (9)
                </button>
              </div>
              <button
                type="button"
                onClick={() => setExpandedModal(true)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-[11px] font-semibold text-ink-700 hover:border-brand-green hover:bg-leaf-50 hover:text-brand-green-dark"
              >
                <Maximize2 className="size-3" aria-hidden /> Expand
              </button>
            </div>

            <FlavorWheelSvg
              showAllFamilies={showAllFamilies}
              mode="filter"
              activeSelection={selection}
              onSelect={setSelection}
              sizeClassName="max-w-65"
            />
          </div>

          <div className="space-y-3 md:col-span-7">
            <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-xs">
              {activeFamily ? (
                <>
                  <div className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full ring-1 ring-black/15"
                      style={{
                        backgroundColor: selection?.descriptor
                          ? getDescriptorColor(selection.descriptor, activeSub?.color ?? activeFamily.color)
                          : activeSub?.color ?? activeFamily.color,
                      }}
                      aria-hidden
                    />
                    <h3 className="font-display text-base font-bold text-brand-black sm:text-lg">
                      {selection?.descriptor
                        ? `${activeFamily.label} · ${selection.descriptor}`
                        : activeSub
                          ? `${activeFamily.label} · ${activeSub.label}`
                          : activeFamily.label}
                    </h3>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-600 sm:text-sm">
                    {activeSub ? activeSub.summary : activeFamily.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(activeSub
                      ? activeSub.descriptors
                      : activeFamily.subfamilies.flatMap((s) => s.descriptors)
                    ).map((desc) => (
                      <span
                        key={desc.label}
                        className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-brand-black"
                      >
                        <span
                          className="size-2 shrink-0 rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: desc.color }}
                          aria-hidden
                        />
                        {desc.label}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-ink-600">
                  Tap any slice on the wheel to preview how our trainees learn to evaluate aroma, acidity, sweetness, and extraction defects.
                </p>
              )}
            </div>

            <ul className="grid gap-2 text-xs text-ink-600 sm:grid-cols-2">
              <li className="rounded-xl border border-ink-100 bg-white px-3 py-2">
                <strong className="text-brand-black">Cupping Calibration:</strong> Taste origins blind &amp; describe notes confidently.
              </li>
              <li className="rounded-xl border border-ink-100 bg-white px-3 py-2">
                <strong className="text-brand-black">Defect Troubleshooting:</strong> Fix sourness, bitterness &amp; stale aromatics fast.
              </li>
            </ul>

            <p className="text-[11px] text-ink-500">{FLAVOR_ATTRIBUTION}.</p>
          </div>
        </div>
      )}

      <FlavorWheelModal
        open={expandedModal}
        onClose={() => setExpandedModal(false)}
        activeSelection={selection}
        onSelect={setSelection}
        initialShowAll={true}
      />
    </section>
  );
}
