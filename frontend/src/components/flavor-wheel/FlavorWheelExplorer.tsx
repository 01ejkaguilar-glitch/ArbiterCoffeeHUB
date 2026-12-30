import { useMemo, useState } from 'react';
import { AlertTriangle, Maximize2, Sparkles, X } from 'lucide-react';
import { FlavorWheelSvg } from './FlavorWheelSvg';
import { FlavorWheelModal } from './FlavorWheelModal';
import {
  FLAVOR_ATTRIBUTION,
  SPECIALTY_FAMILIES,
  beanMatchesFlavorSelection,
  countBeansByFlavor,
  getDescriptorColor,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorFamilyId,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';
import type { CoffeeBean } from '@/types/api';

interface FlavorWheelExplorerProps {
  beans: CoffeeBean[];
  activeSelection: FlavorSelection | null;
  onSelect: (next: FlavorSelection | null) => void;
  onOpenBeanDetails?: (bean: CoffeeBean) => void;
  className?: string;
}

export function FlavorWheelExplorer({
  beans,
  activeSelection,
  onSelect,
  onOpenBeanDetails,
  className,
}: FlavorWheelExplorerProps) {
  const [showAllFamilies, setShowAllFamilies] = useState(false);
  const [expandedModal, setExpandedModal] = useState(false);

  const counts = useMemo(() => countBeansByFlavor(beans), [beans]);

  const matchingBeans = useMemo(() => {
    if (!activeSelection) return [];
    return beans.filter((b) => beanMatchesFlavorSelection(b, activeSelection));
  }, [beans, activeSelection]);

  const activeFamily = activeSelection ? getFlavorFamily(activeSelection.familyId) : undefined;
  const activeSub = activeSelection?.subfamilyId
    ? getFlavorSubfamily(activeSelection.subfamilyId)?.subfamily
    : undefined;

  // Auto-reveal extended ring if user somehow selects an extended family
  const effectiveShowAll = showAllFamilies || activeFamily?.tier === 'extended';

  const popularFamilies = useMemo(() => {
    return [...SPECIALTY_FAMILIES]
      .sort((a, b) => (counts.byFamily[b.id] ?? 0) - (counts.byFamily[a.id] ?? 0))
      .filter((f) => (counts.byFamily[f.id] ?? 0) > 0)
      .slice(0, 4);
  }, [counts]);

  const handleToggleMode = (full: boolean) => {
    setShowAllFamilies(full);
    if (!full && activeFamily?.tier === 'extended') {
      onSelect(null);
    }
  };

  const handleDescriptorToggle = (descriptor: string) => {
    if (!activeSelection) return;
    if (activeSelection.descriptor === descriptor) {
      onSelect({
        familyId: activeSelection.familyId,
        subfamilyId: activeSelection.subfamilyId,
      });
    } else {
      onSelect({
        familyId: activeSelection.familyId,
        subfamilyId: activeSelection.subfamilyId,
        descriptor,
      });
    }
  };

  const availableDescriptors = useMemo(() => {
    if (activeSub) {
      return activeSub.descriptors.map((desc) => ({
        label: desc.label,
        color: desc.color,
        subfamilyId: activeSub.id,
      }));
    }
    if (activeFamily) {
      return activeFamily.subfamilies.flatMap((sub) =>
        sub.descriptors.map((desc) => ({
          label: desc.label,
          color: desc.color,
          subfamilyId: sub.id,
        })),
      );
    }
    return [];
  }, [activeFamily, activeSub]);

  return (
    <section
      aria-label="Interactive Flavor Wheel Explorer"
      className={cn(
        'flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white text-brand-black shadow-soft',
        className,
      )}
    >
      {/* Toolbar matching CoffeeBeltExplorer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 bg-ink-50/60 px-4 py-3 sm:px-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-green-dark ring-1 ring-brand-green/20 sm:text-[11px]">
          <Sparkles className="size-3.5" aria-hidden />
          {effectiveShowAll ? 'Full 9-Family' : 'Flavor Wheel'}
        </span>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-full border border-ink-200 bg-white p-0.5 text-[10px] font-semibold sm:text-[11px]">
            <button
              type="button"
              onClick={() => handleToggleMode(false)}
              className={cn(
                'rounded-full px-2.5 py-1 transition-colors',
                !effectiveShowAll
                  ? 'bg-brand-green-dark text-white shadow-xs'
                  : 'text-ink-600 hover:text-brand-black',
              )}
            >
              Specialty (6)
            </button>
            <button
              type="button"
              onClick={() => handleToggleMode(true)}
              className={cn(
                'rounded-full px-2.5 py-1 transition-colors',
                effectiveShowAll
                  ? 'bg-brand-green-dark text-white shadow-xs'
                  : 'text-ink-600 hover:text-brand-black',
              )}
            >
              Full (9)
            </button>
          </div>

          <button
            type="button"
            onClick={() => setExpandedModal(true)}
            aria-label="Expand full 3-ring flavor wheel"
            title="Expand full 3-ring flavor wheel"
            className="inline-flex h-7 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-[10px] font-semibold text-ink-700 hover:border-brand-green hover:bg-leaf-50 hover:text-brand-green-dark sm:text-[11px]"
          >
            <Maximize2 className="size-3" aria-hidden />
            <span className="hidden sm:inline">Expand</span>
          </button>

          {activeSelection && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              aria-label="Clear flavor filter"
              className="inline-flex h-7 items-center gap-1 rounded-full border border-ink-200 bg-white px-2.5 text-[10px] font-semibold text-ink-700 hover:bg-ink-100 sm:text-[11px]"
            >
              <X className="size-3" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* Wheel Canvas */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 pt-4 pb-2 sm:px-6 sm:pt-5">
        <FlavorWheelSvg
          showAllFamilies={effectiveShowAll}
          mode="filter"
          activeSelection={activeSelection}
          onSelect={onSelect}
          beanCounts={counts}
          sizeClassName="max-w-72.5 sm:max-w-80"
        />
      </div>

      {/* Slice Inspector Panel */}
      <div className="space-y-3 border-t border-ink-100 bg-ink-50/70 p-4 sm:p-5">
        {activeFamily ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                    style={{
                      backgroundColor: activeSelection?.descriptor
                        ? getDescriptorColor(activeSelection.descriptor, activeSub?.color ?? activeFamily.color)
                        : activeSub?.color ?? activeFamily.color,
                    }}
                    aria-hidden
                  />
                  <h3 className="font-display text-base font-bold text-brand-black sm:text-lg">
                    {activeSelection?.descriptor
                      ? `${activeFamily.label} · ${activeSelection.descriptor}`
                      : activeSub
                        ? `${activeFamily.label} · ${activeSub.label}`
                        : activeFamily.label}
                  </h3>
                  {(activeSub?.isCaution || activeFamily.tier === 'extended') && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                      <AlertTriangle className="size-2.5" aria-hidden />
                      {activeSub?.isCaution ? 'Roast / QC' : 'Extended'}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-600">
                  {activeSub ? activeSub.summary : activeFamily.description}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-brand-green-dark ring-1 ring-ink-200 tabular-nums">
                {matchingBeans.length} {matchingBeans.length === 1 ? 'bean' : 'beans'}
              </span>
            </div>

            {availableDescriptors.length > 0 && (
              <div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                  Refine Specific Note
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {availableDescriptors.slice(0, 12).map(({ label, color, subfamilyId }) => {
                    const selected = activeSelection?.descriptor === label;
                    return (
                      <button
                        key={`${subfamilyId}-${label}`}
                        type="button"
                        onClick={() => {
                          if (!activeSelection?.subfamilyId) {
                            onSelect({
                              familyId: activeFamily.id,
                              subfamilyId,
                              descriptor: label,
                            });
                          } else {
                            handleDescriptorToggle(label);
                          }
                        }}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                          selected
                            ? 'border-brand-green-dark bg-brand-green-dark text-white'
                            : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green hover:bg-leaf-50 hover:text-brand-green-dark',
                        )}
                      >
                        <span
                          className="size-2 shrink-0 rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: color }}
                          aria-hidden
                        />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {matchingBeans.length > 0 && onOpenBeanDetails && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-ink-200/70 pt-2.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                  Matches:
                </span>
                {matchingBeans.slice(0, 4).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onOpenBeanDetails(b)}
                    className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-brand-green-dark ring-1 ring-brand-green/25 hover:bg-leaf-50"
                  >
                    {b.name}
                  </button>
                ))}
                {matchingBeans.length > 4 && (
                  <span className="text-[11px] font-medium text-ink-500">
                    +{matchingBeans.length - 4} more below
                  </span>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-ink-600">
              Tap any flavor family or sub-family to filter Arbiter&apos;s beans and highlight their origins on the map.
              {!effectiveShowAll && ' Switch to Full (9) to explore acidity, herbal, and QC defect notes.'}
            </p>
            {popularFamilies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {popularFamilies.map((fam) => (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => onSelect({ familyId: fam.id as FlavorFamilyId })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-700 transition-colors hover:border-brand-green hover:bg-leaf-50 hover:text-brand-green-dark"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: fam.color }}
                      aria-hidden
                    />
                    {fam.label}
                    <span className="text-[10px] font-bold text-ink-500 tabular-nums">
                      {counts.byFamily[fam.id] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-200/80 pt-2.5 text-[10px] text-ink-500 sm:text-[11px]">
          <span className="truncate">{FLAVOR_ATTRIBUTION}</span>
          <span className="shrink-0 font-semibold text-brand-green-dark tabular-nums">
            {activeSelection ? `${matchingBeans.length} / ${beans.length} matched` : `${beans.length} beans`}
          </span>
        </div>
      </div>

      <FlavorWheelModal
        open={expandedModal}
        onClose={() => setExpandedModal(false)}
        beans={beans}
        activeSelection={activeSelection}
        onSelect={onSelect}
        onOpenBeanDetails={onOpenBeanDetails}
        initialShowAll={true}
      />
    </section>
  );
}
