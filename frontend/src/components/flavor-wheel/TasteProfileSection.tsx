import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, Save, Sparkles } from 'lucide-react';
import { FlavorWheelSvg } from '@/components/flavor-wheel/FlavorWheelSvg';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/primitives';
import { useSaveTastePreferences } from '@/lib/customerQueries';
import { useCoffeeBeans, useTodayFeaturedOrigins } from '@/lib/queries';
import { errorMessage } from '@/lib/api';
import {
  ACIDITY_OPTIONS,
  BREW_STYLE_OPTIONS,
  FLAVOR_ATTRIBUTION,
  MILK_PREFERENCE_OPTIONS,
  PROCESS_OPTIONS,
  SERVING_TEMP_OPTIONS,
  getFlavorFamily,
  scoreBeanAgainstTastePreferences,
  splitTastingNotes,
  type AcidityLevelId,
  type BrewStyleId,
  type FlavorFamilyId,
  type MilkPreferenceId,
  type ServingTempId,
} from '@/lib/flavorWheel';
import { cn } from '@/lib/utils';

const MAX_FAMILIES = 4;

interface TasteProfileSectionProps {
  initialPrefs?: Record<string, unknown> | null;
}

export function TasteProfileSection({ initialPrefs }: TasteProfileSectionProps) {
  const { data: beans = [] } = useCoffeeBeans();
  const { data: todayData } = useTodayFeaturedOrigins();
  const savePrefs = useSaveTastePreferences();

  const [showAllFamilies, setShowAllFamilies] = useState(false);
  const [selectedFamilies, setSelectedFamilies] = useState<FlavorFamilyId[]>([]);
  const [selectedNotes, setSelectedNotes] = useState<string[]>([]);
  const [favoriteRoast, setFavoriteRoast] = useState<string>('any');
  const [brewStyle, setBrewStyle] = useState<BrewStyleId>('any');
  const [servingTemp, setServingTemp] = useState<ServingTempId>('any');
  const [acidityLevel, setAcidityLevel] = useState<AcidityLevelId>('any');
  const [milkPreference, setMilkPreference] = useState<MilkPreferenceId>('any');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!initialPrefs) return;
    const rawFamilies = Array.isArray(initialPrefs.flavor_families)
      ? (initialPrefs.flavor_families.filter((f) => typeof f === 'string') as FlavorFamilyId[])
      : [];
    const rawNotes = Array.isArray(initialPrefs.flavor_notes)
      ? initialPrefs.flavor_notes.filter((n): n is string => typeof n === 'string')
      : typeof initialPrefs.taste_notes === 'string'
        ? splitTastingNotes(initialPrefs.taste_notes)
        : [];
    const rawRoast = typeof initialPrefs.favorite_roast === 'string' ? initialPrefs.favorite_roast : 'any';
    const rawBrew = typeof initialPrefs.brew_style === 'string' ? initialPrefs.brew_style : 'any';
    const rawTemp = typeof initialPrefs.serving_temp === 'string' ? initialPrefs.serving_temp : 'any';
    const rawAcidity = typeof initialPrefs.acidity_level === 'string' ? initialPrefs.acidity_level : 'any';
    const rawMilk = typeof initialPrefs.milk_preference === 'string' ? initialPrefs.milk_preference : 'any';

    setSelectedFamilies(rawFamilies.slice(0, MAX_FAMILIES));
    setSelectedNotes(rawNotes);
    setFavoriteRoast(rawRoast || 'any');
    setBrewStyle(
      BREW_STYLE_OPTIONS.some((o) => o.id === rawBrew) ? (rawBrew as BrewStyleId) : 'any',
    );
    setServingTemp(
      SERVING_TEMP_OPTIONS.some((o) => o.id === rawTemp) ? (rawTemp as ServingTempId) : 'any',
    );
    setAcidityLevel(
      ACIDITY_OPTIONS.some((o) => o.id === rawAcidity) ? (rawAcidity as AcidityLevelId) : 'any',
    );
    setMilkPreference(
      MILK_PREFERENCE_OPTIONS.some((o) => o.id === rawMilk) ? (rawMilk as MilkPreferenceId) : 'any',
    );

    if (rawFamilies.some((id) => getFlavorFamily(id)?.tier === 'extended')) {
      setShowAllFamilies(true);
    }
  }, [initialPrefs]);

  const todayBeanIds = useMemo(() => {
    const ids = new Set<number>();
    for (const o of todayData?.origins ?? []) {
      if (o.coffee_bean?.id) ids.add(o.coffee_bean.id);
    }
    return ids;
  }, [todayData]);

  const toggleFamily = (id: FlavorFamilyId) => {
    setMsg(null);
    setSelectedFamilies((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_FAMILIES) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const toggleNote = (note: string) => {
    setMsg(null);
    setSelectedNotes((prev) =>
      prev.includes(note) ? prev.filter((item) => item !== note) : [...prev, note],
    );
  };

  const suggestedDescriptors = useMemo(() => {
    const list: Array<{ label: string; color: string }> = [];
    const seen = new Set<string>();
    for (const famId of selectedFamilies) {
      const fam = getFlavorFamily(famId);
      if (!fam) continue;
      for (const sub of fam.subfamilies) {
        if (sub.isCaution) continue;
        for (const desc of sub.descriptors) {
          if (!seen.has(desc.label)) {
            seen.add(desc.label);
            list.push({ label: desc.label, color: desc.color });
          }
        }
      }
    }
    return list;
  }, [selectedFamilies]);

  const matchedBeans = useMemo(() => {
    if (
      selectedFamilies.length === 0 &&
      selectedNotes.length === 0 &&
      favoriteRoast === 'any' &&
      acidityLevel === 'any'
    ) {
      return [];
    }
    return beans
      .map((bean) => ({
        bean,
        ...scoreBeanAgainstTastePreferences(bean, {
          flavor_families: selectedFamilies,
          flavor_notes: selectedNotes,
          favorite_roast: favoriteRoast,
          acidity_level: acidityLevel,
        }),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);
  }, [beans, selectedFamilies, selectedNotes, favoriteRoast, acidityLevel]);

  const hasAnySelection =
    selectedFamilies.length > 0 ||
    selectedNotes.length > 0 ||
    favoriteRoast !== 'any' ||
    brewStyle !== 'any' ||
    servingTemp !== 'any' ||
    acidityLevel !== 'any' ||
    milkPreference !== 'any';

  const handleSave = async () => {
    setMsg(null);
    setErr(null);
    const familyLabels = selectedFamilies
      .map((id) => getFlavorFamily(id)?.label)
      .filter((v): v is string => Boolean(v));
    const tasteNotesString = Array.from(new Set([...selectedNotes, ...familyLabels])).join(', ');

    try {
      await savePrefs.mutateAsync({
        flavor_families: selectedFamilies,
        flavor_notes: selectedNotes,
        favorite_roast: favoriteRoast === 'any' ? null : favoriteRoast,
        brew_style: brewStyle === 'any' ? null : brewStyle,
        serving_temp: servingTemp === 'any' ? null : servingTemp,
        acidity_level: acidityLevel === 'any' ? null : acidityLevel,
        milk_preference: milkPreference === 'any' ? null : milkPreference,
        taste_notes: tasteNotesString || null,
      });
      setMsg('Taste profile saved! Your origin & drink recommendations now reflect your specialty palate.');
    } catch (error) {
      setErr(errorMessage(error));
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-5 sm:rounded-3xl sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <h3 className="font-display text-lg font-bold sm:text-xl">My Taste Profile</h3>
          <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">
            Pick up to {MAX_FAMILIES} flavor families you love so we can match Arbiter&apos;s origins to your palate.
          </p>
        </div>
        <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setShowAllFamilies(false)}
            className={cn(
              'rounded-full px-2.5 py-1 transition-colors',
              !showAllFamilies ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
            )}
          >
            Specialty (6)
          </button>
          <button
            type="button"
            onClick={() => setShowAllFamilies(true)}
            className={cn(
              'rounded-full px-2.5 py-1 transition-colors',
              showAllFamilies ? 'bg-brand-green-dark text-white shadow-xs' : 'text-ink-600 hover:text-brand-black',
            )}
          >
            Full (9)
          </button>
        </div>
      </div>

      {msg && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-brand-green/25 bg-leaf-50 px-3.5 py-2.5 text-xs font-medium text-brand-green-dark sm:px-4 sm:py-3 sm:text-sm">
          <CheckCircle2 className="size-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 sm:px-4 sm:py-3 sm:text-sm">
          {err}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Interactive Wheel */}
        <div className="flex flex-col items-center rounded-2xl border border-ink-100 bg-ink-50/60 p-4 lg:col-span-5">
          <FlavorWheelSvg
            showAllFamilies={showAllFamilies}
            mode="multi-family"
            selectedFamilies={selectedFamilies}
            onToggleFamily={toggleFamily}
            sizeClassName="max-w-67.5 sm:max-w-72.5"
            hubSubtitle={`${selectedFamilies.length} / ${MAX_FAMILIES} picked`}
          />
          <p className="mt-2 text-center text-[10px] text-ink-500">{FLAVOR_ATTRIBUTION}</p>
        </div>

        {/* Controls & Matches */}
        <div className="space-y-4 lg:col-span-7">
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
              Selected Families ({selectedFamilies.length}/{MAX_FAMILIES})
            </p>
            {selectedFamilies.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-200 bg-ink-50/60 px-3 py-2.5 text-xs text-ink-500">
                Tap any slice on the wheel — for example <strong>Nutty / Cocoa</strong>, <strong>Sweet</strong>, or <strong>Fruity</strong>.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {selectedFamilies.map((id) => {
                  const fam = getFlavorFamily(id);
                  if (!fam) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleFamily(id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1 text-xs font-semibold text-brand-black hover:bg-ink-50"
                    >
                      <span className="size-2 rounded-full" style={{ backgroundColor: fam.color }} aria-hidden />
                      {fam.label} ×
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {suggestedDescriptors.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                Favorite Specific Notes (Optional)
              </p>
              <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                {suggestedDescriptors.map(({ label, color }) => {
                  const active = selectedNotes.includes(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleNote(label)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        active
                          ? 'border-brand-green-dark bg-brand-green-dark text-white'
                          : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green hover:bg-leaf-50',
                      )}
                    >
                      {!active && <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} aria-hidden />}
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5 sm:p-4">
            <div className="mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-green-dark">
                Cup &amp; Brew Profile
              </p>
              <p className="mt-0.5 text-[11px] text-ink-500">
                Tell our baristas how you enjoy specialty coffee — no artificial syrups assumed.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-600">
                  Processing Method
                </span>
                <select
                  value={favoriteRoast}
                  onChange={(e) => {
                    setMsg(null);
                    setFavoriteRoast(e.target.value);
                  }}
                  className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-black focus:border-brand-green focus:outline-none sm:text-sm"
                >
                  {PROCESS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-600">
                  Preferred Brew Method
                </span>
                <select
                  value={brewStyle}
                  onChange={(e) => {
                    setMsg(null);
                    setBrewStyle(e.target.value as BrewStyleId);
                  }}
                  className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-black focus:border-brand-green focus:outline-none sm:text-sm"
                >
                  {BREW_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-600">
                  Cupping Acidity
                </span>
                <select
                  value={acidityLevel}
                  onChange={(e) => {
                    setMsg(null);
                    setAcidityLevel(e.target.value as AcidityLevelId);
                  }}
                  className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-black focus:border-brand-green focus:outline-none sm:text-sm"
                >
                  {ACIDITY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — {opt.hint}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-600">
                  Milk Preference
                </span>
                <select
                  value={milkPreference}
                  onChange={(e) => {
                    setMsg(null);
                    setMilkPreference(e.target.value as MilkPreferenceId);
                  }}
                  className="h-10 w-full rounded-xl border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-black focus:border-brand-green focus:outline-none sm:text-sm"
                >
                  {MILK_PREFERENCE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-600">
                  Serving Style
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {SERVING_TEMP_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMsg(null);
                        setServingTemp(opt.id);
                      }}
                      className={cn(
                        'h-9 rounded-xl border text-xs font-semibold transition-colors',
                        servingTemp === opt.id
                          ? 'border-brand-green-dark bg-brand-green-dark text-white'
                          : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="button" onClick={() => void handleSave()} loading={savePrefs.isPending}>
              <Save className="size-4" aria-hidden /> Save Taste Profile
            </Button>
            {hasAnySelection && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedFamilies([]);
                  setSelectedNotes([]);
                  setFavoriteRoast('any');
                  setBrewStyle('any');
                  setServingTemp('any');
                  setAcidityLevel('any');
                  setMilkPreference('any');
                  setMsg(null);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden /> Reset
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Live Matched Beans Preview */}
      {matchedBeans.length > 0 && (
        <div className="space-y-2.5 border-t border-ink-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-green-dark">
              <Sparkles className="size-3.5" aria-hidden />
              Top Matches for Your Palate
            </p>
            <ButtonLink to="/beans" variant="ghost" size="sm">
              Explore All Beans <ArrowRight className="size-3.5" aria-hidden />
            </ButtonLink>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {matchedBeans.map(({ bean, matchPercent, matchedLabels }) => {
              const servingToday = todayBeanIds.has(bean.id);
              return (
                <div
                  key={bean.id}
                  className={cn(
                    'rounded-2xl border p-3',
                    servingToday ? 'border-amber-200 bg-amber-50/70' : 'border-ink-100 bg-ink-50/60',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="truncate font-display text-sm font-bold text-brand-black">{bean.name}</p>
                    {servingToday ? (
                      <Badge tone="muted" className="bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800 ring-amber-200">
                        Serving Today
                      </Badge>
                    ) : (
                      <Badge tone="green" className="px-1.5 py-0.5 text-[10px] tabular-nums">
                        {matchPercent}% Match
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-ink-500">
                    {bean.origin_country}
                    {bean.processing_method ? ` · ${bean.processing_method}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {matchedLabels.slice(0, 3).map((lbl) => (
                      <Badge key={lbl} tone="green" className="px-2 py-0.5 text-[10px]">
                        {lbl}
                      </Badge>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
