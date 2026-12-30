import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import {
  ALL_FLAVOR_FAMILIES,
  SPECIALTY_FAMILIES,
  analyzeBeanFlavors,
  getFlavorFamily,
  hasNoteInString,
  toggleNoteInString,
  type FlavorFamilyId,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

interface TastingNotePickerProps {
  value: string;
  onChange: (next: string) => void;
}

export function TastingNotePicker({ value, onChange }: TastingNotePickerProps) {
  const [open, setOpen] = useState(false);
  const [showExtended, setShowExtended] = useState(false);
  const [activeFamilyId, setActiveFamilyId] = useState<FlavorFamilyId>('nutty-cocoa');

  const analysis = useMemo(() => analyzeBeanFlavors(value), [value]);
  const detectedFamilies = useMemo(
    () =>
      Array.from(analysis.familyIds)
        .map((id) => getFlavorFamily(id))
        .filter((f): f is NonNullable<typeof f> => Boolean(f)),
    [analysis.familyIds],
  );

  const visibleFamilies = showExtended ? ALL_FLAVOR_FAMILIES : SPECIALTY_FAMILIES;
  const activeFamily =
    visibleFamilies.find((f) => f.id === activeFamilyId) ?? visibleFamilies[0];

  const descriptors = useMemo(() => {
    if (!activeFamily) return [];
    const items: Array<{ label: string; color: string; isCaution?: boolean }> = [];
    for (const sub of activeFamily.subfamilies) {
      for (const desc of sub.descriptors) {
        items.push({ label: desc.label, color: desc.color, isCaution: sub.isCaution });
      }
    }
    return items;
  }, [activeFamily]);

  return (
    <div className="rounded-xl border border-ink-200 bg-ink-50/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-ink-700 transition-colors hover:text-brand-green-dark"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Sparkles className="size-3.5 shrink-0 text-brand-green-dark" aria-hidden />
          <span>Pick from Flavor Wheel</span>
          {detectedFamilies.length > 0 && (
            <span className="inline-flex items-center gap-1 pl-1">
              {detectedFamilies.map((fam) => (
                <span
                  key={fam.id}
                  title={fam.label}
                  className="size-2 rounded-full ring-1 ring-white"
                  style={{ backgroundColor: fam.color }}
                />
              ))}
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp className="size-3.5 shrink-0 text-ink-500" aria-hidden />
        ) : (
          <ChevronDown className="size-3.5 shrink-0 text-ink-500" aria-hidden />
        )}
      </button>

      {open && (
        <div className="space-y-2.5 border-t border-ink-200/80 bg-white p-2.5 sm:p-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleFamilies.map((fam) => {
              const selected = activeFamily?.id === fam.id;
              return (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => setActiveFamilyId(fam.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    selected
                      ? 'border-brand-black bg-brand-black text-white'
                      : 'border-ink-200 bg-ink-50 text-ink-700 hover:bg-leaf-50',
                  )}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: fam.color }}
                    aria-hidden
                  />
                  {fam.shortLabel}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setShowExtended((v) => !v);
                if (showExtended && getFlavorFamily(activeFamilyId)?.tier === 'extended') {
                  setActiveFamilyId('fruity');
                }
              }}
              className="rounded-full border border-dashed border-ink-300 px-2.5 py-1 text-[11px] font-semibold text-ink-500 hover:border-brand-green-dark hover:text-brand-green-dark"
            >
              {showExtended ? 'Specialty only' : '+ More (Sour / Green)'}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {descriptors.map(({ label, color, isCaution }) => {
              const active = hasNoteInString(value, label);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange(toggleNoteInString(value, label))}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                    active
                      ? 'border-brand-green-dark bg-brand-green-dark text-white'
                      : isCaution
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:border-amber-300'
                        : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green hover:bg-leaf-50 hover:text-brand-green-dark',
                  )}
                >
                  {active ? (
                    <Check className="size-3" aria-hidden />
                  ) : (
                    <span
                      className="size-2 shrink-0 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: color }}
                      aria-hidden
                    />
                  )}
                  {label}
                </button>
              );
            })}
          </div>

          <p className="text-[10px] text-ink-500">
            Click chips to add or remove standardized notes without erasing custom descriptions above.
          </p>
        </div>
      )}
    </div>
  );
}
