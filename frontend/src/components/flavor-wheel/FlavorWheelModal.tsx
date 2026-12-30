import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCcw, Search, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FlavorWheelSvg } from './FlavorWheelSvg';
import {
  ALL_FLAVOR_FAMILIES,
  FLAVOR_ATTRIBUTION,
  beanMatchesFlavorSelection,
  countBeansByFlavor,
  getDescriptorColor,
  getFlavorFamily,
  getFlavorSubfamily,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';
import type { CoffeeBean } from '@/types/api';

interface FlavorWheelModalProps {
  open: boolean;
  onClose: () => void;
  beans?: CoffeeBean[];
  activeSelection: FlavorSelection | null;
  onSelect: (next: FlavorSelection | null) => void;
  onOpenBeanDetails?: (bean: CoffeeBean) => void;
  initialShowAll?: boolean;
  theme?: 'light' | 'dark';
}

export function FlavorWheelModal({
  open,
  onClose,
  beans,
  activeSelection,
  onSelect,
  onOpenBeanDetails,
  initialShowAll = true,
  theme = 'light',
}: FlavorWheelModalProps) {
  const [showAllFamilies, setShowAllFamilies] = useState(initialShowAll);
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (open) {
      setShowAllFamilies(initialShowAll);
      setZoom(1);
    }
  }, [open, initialShowAll]);

  const counts = useMemo(() => (beans ? countBeansByFlavor(beans) : undefined), [beans]);

  const matchingBeans = useMemo(() => {
    if (!beans || !activeSelection) return [];
    return beans.filter((b) => beanMatchesFlavorSelection(b, activeSelection));
  }, [beans, activeSelection]);

  const activeFamily = activeSelection ? getFlavorFamily(activeSelection.familyId) : undefined;
  const activeSub = activeSelection?.subfamilyId
    ? getFlavorSubfamily(activeSelection.subfamilyId)?.subfamily
    : undefined;
  const activeDescriptor = activeSelection?.descriptor;

  const effectiveShowAll = showAllFamilies || activeFamily?.tier === 'extended';

  const activeSwatch = activeDescriptor
    ? getDescriptorColor(activeDescriptor, activeSub?.color ?? activeFamily?.color)
    : activeSub?.color ?? activeFamily?.color;

  const siblingDescriptors = useMemo(() => {
    if (activeSub) return activeSub.descriptors;
    if (activeFamily) return activeFamily.subfamilies.flatMap((s) => s.descriptors);
    return [];
  }, [activeFamily, activeSub]);

  const handleToggleMode = (full: boolean) => {
    setShowAllFamilies(full);
    if (!full && activeFamily?.tier === 'extended') {
      onSelect(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Full 3-Ring Coffee Flavor Wheel"
      subtitle="All 9 sensory families, 28 sub-families & 85 exact-color tasting notes"
      maxWidthClass="sm:max-w-6xl"
      bodyClassName="space-y-3 sm:space-y-4"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-ink-500">{FLAVOR_ATTRIBUTION}</span>
          <div className="flex items-center gap-2">
            {activeSelection && (
              <Button type="button" variant="outline" size="sm" onClick={() => onSelect(null)}>
                Clear Selection
              </Button>
            )}
            <Button type="button" size="sm" onClick={onClose}>
              {beans && activeSelection ? 'Apply & Close' : 'Done'}
            </Button>
          </div>
        </div>
      }
    >
      {/* Controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => handleToggleMode(false)}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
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
                'rounded-full px-3 py-1 transition-colors',
                effectiveShowAll
                  ? 'bg-brand-green-dark text-white shadow-xs'
                  : 'text-ink-600 hover:text-brand-black',
              )}
            >
              Full (9)
            </button>
          </div>

          <div className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-ink-700">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={zoom <= 1}
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              className="flex size-6 items-center justify-center rounded-full hover:bg-ink-100 disabled:opacity-40"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <span className="min-w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              aria-label="Zoom in"
              disabled={zoom >= 2}
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
              className="flex size-6 items-center justify-center rounded-full hover:bg-ink-100 disabled:opacity-40"
            >
              <ZoomIn className="size-3.5" />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                aria-label="Reset zoom"
                onClick={() => setZoom(1)}
                className="flex size-6 items-center justify-center rounded-full hover:bg-ink-100"
              >
                <RotateCcw className="size-3" />
              </button>
            )}
          </div>
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Highlight flavor (e.g. Lemon, Jasmine)..."
            aria-label="Search and highlight flavor note"
            className="h-9 w-full rounded-full border border-ink-200 bg-white pr-8 pl-8 text-xs text-brand-black placeholder:text-ink-400 focus:border-brand-green-dark focus:outline-none sm:text-sm"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear flavor search"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Interactive Wheel + Side Inspector */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
        <div
          className={cn(
            'max-h-[65dvh] overflow-auto rounded-2xl border border-ink-100 p-2 sm:p-4 lg:col-span-8',
            theme === 'dark' ? 'bg-[#0e1f16]' : 'bg-ink-50/70',
          )}
        >
          <div
            className="mx-auto min-w-140 transition-[width] duration-200 sm:min-w-165"
            style={{ width: `${zoom * 100}%` }}
          >
            <FlavorWheelSvg
              variant="full"
              theme={theme}
              showAllFamilies={effectiveShowAll}
              mode="filter"
              activeSelection={activeSelection}
              onSelect={onSelect}
              beanCounts={counts}
              searchQuery={searchQuery}
              sizeClassName="w-full"
            />
          </div>
          <p className="mt-2 text-center text-[11px] text-ink-500 lg:hidden">
            Scroll or zoom to inspect all 85 outer flavor notes.
          </p>
        </div>

        {/* Right Inspector */}
        <aside className="space-y-3 rounded-2xl border border-ink-100 bg-ink-50/60 p-4 lg:col-span-4">
          {activeFamily ? (
            <>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                  <span>{activeFamily.label}</span>
                  {activeSub && (
                    <>
                      <span>→</span>
                      <span>{activeSub.label}</span>
                    </>
                  )}
                  {activeDescriptor && !activeSub?.isTerminal && (
                    <>
                      <span>→</span>
                      <span className="text-brand-green-dark">{activeDescriptor}</span>
                    </>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="size-3.5 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: activeSwatch }}
                      aria-hidden
                    />
                    <h3 className="font-display text-lg font-bold text-brand-black">
                      {activeDescriptor ?? activeSub?.label ?? activeFamily.label}
                    </h3>
                  </div>
                  {beans && (
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-brand-green-dark ring-1 ring-ink-200 tabular-nums">
                      {matchingBeans.length} {matchingBeans.length === 1 ? 'bean' : 'beans'}
                    </span>
                  )}
                </div>

                {(activeSub?.isCaution || activeFamily.tier === 'extended') && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-200">
                    <AlertTriangle className="size-3" aria-hidden />
                    {activeSub?.isCaution ? 'Roast / QC Defect Note' : 'Extended Sensory Family'}
                  </span>
                )}

                <p className="text-xs leading-relaxed text-ink-600">
                  {activeSub ? activeSub.summary : activeFamily.description}
                </p>
              </div>

              {siblingDescriptors.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                    Notes in this slice
                  </p>
                  <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {siblingDescriptors.map((desc) => {
                      const isActive = activeDescriptor?.toLowerCase() === desc.label.toLowerCase();
                      return (
                        <button
                          key={desc.label}
                          type="button"
                          onClick={() => {
                            const parentSub =
                              activeSub ??
                              activeFamily.subfamilies.find((s) =>
                                s.descriptors.some((d) => d.label === desc.label),
                              );
                            onSelect({
                              familyId: activeFamily.id,
                              subfamilyId: parentSub?.id,
                              descriptor: isActive ? undefined : desc.label,
                            });
                          }}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                            isActive
                              ? 'border-brand-green-dark bg-brand-green-dark text-white'
                              : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green hover:bg-leaf-50',
                          )}
                        >
                          <span
                            className="size-2 shrink-0 rounded-full ring-1 ring-black/15"
                            style={{ backgroundColor: desc.color }}
                            aria-hidden
                          />
                          {desc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {beans && (
                <div className="border-t border-ink-200/70 pt-3">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-500">
                    Matching Arbiter Beans
                  </p>
                  {matchingBeans.length === 0 ? (
                    <p className="text-xs text-ink-500">
                      No beans currently in catalog carry this exact note — try broadening to the parent sub-family or family.
                    </p>
                  ) : (
                    <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
                      {matchingBeans.map((bean) => (
                        <button
                          key={bean.id}
                          type="button"
                          onClick={() => {
                            onOpenBeanDetails?.(bean);
                            onClose();
                          }}
                          className="rounded-full border border-brand-green/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-green-dark hover:bg-leaf-50"
                        >
                          {bean.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div>
                <h3 className="font-display text-base font-bold text-brand-black">Explore Every Flavor Note</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-600">
                  Read from the center outward: pick a core family, move to its sub-family, and click any outer color slice to inspect its exact tasting note.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(effectiveShowAll ? ALL_FLAVOR_FAMILIES : ALL_FLAVOR_FAMILIES.filter((f) => f.tier === 'specialty')).map((fam) => (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => onSelect({ familyId: fam.id })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-700 hover:border-brand-green hover:bg-leaf-50"
                  >
                    <span
                      className="size-2.5 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: fam.color }}
                      aria-hidden
                    />
                    {fam.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </Modal>
  );
}
