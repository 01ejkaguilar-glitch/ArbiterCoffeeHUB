import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Leaf, Search, Sparkles, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { BeanCard } from '@/components/Cards';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import { CoffeeBeltExplorer } from '@/components/coffee-belt/CoffeeBeltExplorer';
import { FlavorWheelExplorer } from '@/components/flavor-wheel/FlavorWheelExplorer';
import { FlavorWheelSvg } from '@/components/flavor-wheel/FlavorWheelSvg';
import { HowToTasteGuide } from '@/components/flavor-wheel/HowToTasteGuide';
import { WHAT_IS_SPECIALTY_COFFEE } from '@/data/brandStory';
import { assetUrl } from '@/lib/api';
import {
  analyzeBeanFlavors,
  beanMatchesFlavorSelection,
  getDescriptorColor,
  getFlavorFamily,
  getFlavorSubfamily,
  hasConfiguredTasteProfile,
  scoreBeanAgainstTastePreferences,
  type CustomerTastePrefs,
  type FlavorSelection,
} from '@/lib/flavorWheel';
import { useAuth } from '@/context/AuthContext';
import { useCustomerProfile } from '@/lib/customerQueries';
import { useCoffeeBeans, useTodayFeaturedOrigins } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { CoffeeBean } from '@/types/api';

export default function BeansPage() {
  const { isAuthenticated } = useAuth();
  const { data: customerProfile } = useCustomerProfile();
  const { data: beans = [], isLoading } = useCoffeeBeans();
  const { data: todayData } = useTodayFeaturedOrigins();
  const [search, setSearch] = useState('');
  const [origin, setOrigin] = useState<string>('all');
  const [flavorFilter, setFlavorFilter] = useState<FlavorSelection | null>(null);
  const [matchMyTaste, setMatchMyTaste] = useState(false);
  const [selectedBean, setSelectedBean] = useState<CoffeeBean | null>(null);

  const tastePrefs = (customerProfile?.taste_preferences ?? null) as CustomerTastePrefs | null;
  const hasTaste = isAuthenticated && hasConfiguredTasteProfile(tastePrefs);

  const todayBeanIds = useMemo(() => {
    const ids = new Set<number>();
    for (const o of todayData?.origins ?? []) {
      if (o.coffee_bean?.id) ids.add(o.coffee_bean.id);
    }
    return ids;
  }, [todayData]);

  const selectedAnalysis = useMemo(
    () => analyzeBeanFlavors(selectedBean?.tasting_notes),
    [selectedBean],
  );

  const originCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of beans) {
      if (b.origin_country) {
        map.set(b.origin_country, (map.get(b.origin_country) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [beans]);

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return beans.filter((b) => {
      if (origin !== 'all' && b.origin_country !== origin) return false;
      if (!q) return true;
      return [b.name, b.origin_country, b.region, b.tasting_notes, b.processing_method, b.variety]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [beans, origin, search]);

  const beanMatchMap = useMemo(() => {
    const map = new Map<number, { score: number; matchPercent: number; matchedLabels: string[] }>();
    if (!hasTaste || !tastePrefs) return map;
    for (const b of beans) {
      map.set(b.id, scoreBeanAgainstTastePreferences(b, tastePrefs));
    }
    return map;
  }, [beans, hasTaste, tastePrefs]);

  const filtered = useMemo(() => {
    const list = baseFiltered.filter((b) => beanMatchesFlavorSelection(b, flavorFilter));
    if (matchMyTaste && hasTaste) {
      return [...list].sort(
        (a, b) => (beanMatchMap.get(b.id)?.score ?? 0) - (beanMatchMap.get(a.id)?.score ?? 0),
      );
    }
    return list;
  }, [baseFiltered, flavorFilter, matchMyTaste, hasTaste, beanMatchMap]);

  const visibleBeanIds = useMemo(() => new Set(filtered.map((b) => b.id)), [filtered]);

  const activeFlavorLabel = useMemo(() => {
    if (!flavorFilter) return null;
    if (flavorFilter.descriptor) return flavorFilter.descriptor;
    if (flavorFilter.subfamilyId) {
      return getFlavorSubfamily(flavorFilter.subfamilyId)?.subfamily.label ?? null;
    }
    return getFlavorFamily(flavorFilter.familyId)?.label ?? null;
  }, [flavorFilter]);

  return (
    <>
      <Seo
        title="Our Beans"
        description="Explore Arbiter Coffee Shop's single-origin beans and signature blends — tasting notes, elevation, processing methods, and origins."
        path="/beans"
      />

      <PageHero
        eyebrow="Single-Origin & House Blends"
        title="Beans with a story"
        description="From Philippine highlands to celebrated global origins — discover the roasts behind your cup."
      >
        <div className="mt-4 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:items-center sm:gap-3">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/60 sm:left-4 sm:size-5" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by origin, tasting note, or process..."
              aria-label="Search coffee beans"
              className="h-10 w-full rounded-full border border-white/20 bg-white/10 pr-9 pl-10 text-sm text-white placeholder:text-white/60 backdrop-blur transition-colors focus:border-white focus:bg-white/15 focus:outline-none sm:h-12 sm:pr-10 sm:pl-11 sm:text-base"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          {!isLoading && beans.length > 0 && (
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs tabular-nums">
              <Leaf className="size-3.5 text-emerald-300" aria-hidden />
              {beans.length} {beans.length === 1 ? 'origin' : 'origins & blends'}
            </span>
          )}
        </div>
      </PageHero>

      <section className="section pt-5 sm:pt-12">
        <div className="container-page">
          {originCounts.length > 0 && (
            <div className="mb-3 flex flex-col gap-1.5 sm:mb-7 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <ScrollStrip fadeFrom="white" role="tablist" aria-label="Filter by origin country" className="min-w-0 flex-1" contentClassName="gap-1.5 pb-1 sm:gap-2">
                <button
                  type="button"
                  role="tab"
                  aria-selected={origin === 'all'}
                  onClick={() => setOrigin('all')}
                  className={cn(
                    'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
                    origin === 'all'
                      ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                      : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                  )}
                >
                  All Origins
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      origin === 'all' ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                    )}
                  >
                    {beans.length}
                  </span>
                </button>
                {originCounts.map(([country, count]) => (
                  <button
                    key={country}
                    type="button"
                    role="tab"
                    aria-selected={origin === country}
                    onClick={() => setOrigin(country)}
                    className={cn(
                      'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
                      origin === country
                        ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                        : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                    )}
                  >
                    {country}
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        origin === country ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                      )}
                    >
                      {count}
                    </span>
                  </button>
                ))}
              </ScrollStrip>

              {!isLoading && (
                <div className="flex flex-wrap items-center gap-2">
                  {hasTaste ? (
                    <button
                      type="button"
                      aria-pressed={matchMyTaste}
                      onClick={() => setMatchMyTaste((v) => !v)}
                      className={cn(
                        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
                        matchMyTaste
                          ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-xs'
                          : 'border-brand-green/35 bg-leaf-50/70 text-brand-green-dark hover:border-brand-green-dark',
                      )}
                    >
                      <Sparkles className="size-3.5" aria-hidden />
                      Match My Taste
                    </button>
                  ) : isAuthenticated ? (
                    <Link
                      to="/account/profile?tab=taste"
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-green-dark hover:bg-leaf-50"
                    >
                      <Sparkles className="size-3" aria-hidden />
                      Personalize Taste Profile →
                    </Link>
                  ) : null}
                  {filtered.length !== beans.length && (
                    <p className="text-[11px] font-medium text-ink-500 tabular-nums sm:hidden">
                      Showing {filtered.length} of {beans.length} origins
                    </p>
                  )}
                  <Badge tone="muted" className="hidden w-fit shrink-0 tabular-nums sm:inline-flex">
                    Showing {filtered.length} of {beans.length}
                  </Badge>
                </div>
              )}
            </div>
          )}

          <div className="mb-4 flex flex-col gap-2 rounded-2xl border border-brand-green/20 bg-leaf-50/70 p-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-4">
            <div className="flex items-start gap-2.5 sm:items-center sm:gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white">
                <Award className="size-4.5" aria-hidden />
              </span>
              <div>
                <p className="text-xs font-bold text-brand-black sm:text-sm">
                  {WHAT_IS_SPECIALTY_COFFEE.title} · <span className="text-brand-green-dark">{WHAT_IS_SPECIALTY_COFFEE.scale}</span>
                </p>
                <p className="text-[11px] leading-snug text-ink-600 sm:text-xs">
                  Third-wave Arabica scored 80+ by the Specialty Coffee Association — brewed with no artificial syrups so natural origin notes shine.
                </p>
              </div>
            </div>
            <Badge tone="green" className="w-fit shrink-0">No Artificial Syrups</Badge>
          </div>

          {!isLoading && beans.length > 0 && (
            <>
              <div className="mb-4 grid gap-4 sm:mb-6 lg:grid-cols-12 lg:items-stretch">
                <CoffeeBeltExplorer
                  mode="full"
                  layout="compact-panel"
                  beans={beans}
                  visibleBeanIds={visibleBeanIds}
                  todayBeanIds={todayBeanIds}
                  activeRegionFilter={origin}
                  onOpenBeanDetails={setSelectedBean}
                  className="lg:col-span-7"
                />
                <FlavorWheelExplorer
                  beans={baseFiltered}
                  activeSelection={flavorFilter}
                  onSelect={setFlavorFilter}
                  onOpenBeanDetails={setSelectedBean}
                  className="lg:col-span-5"
                />
              </div>

              <HowToTasteGuide className="mb-5 sm:mb-8" />
            </>
          )}

          {flavorFilter && activeFlavorLabel && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand-green/25 bg-leaf-50/75 px-3.5 py-2 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-2 font-medium text-brand-black">
                <span
                  className="size-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      (flavorFilter.subfamilyId &&
                        getFlavorSubfamily(flavorFilter.subfamilyId)?.subfamily.color) ||
                      getFlavorFamily(flavorFilter.familyId)?.color ||
                      '#006837',
                  }}
                  aria-hidden
                />
                Filtered by flavor: <strong>{activeFlavorLabel}</strong>
                <span className="text-ink-500 tabular-nums">({filtered.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setFlavorFilter(null)}
                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
              >
                <X className="size-3.5" aria-hidden /> Clear flavor
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-3/4 rounded-2xl sm:rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {filtered.map((bean) => {
                const match = beanMatchMap.get(bean.id);
                const showMatch = hasTaste && match && match.score > 0;
                return (
                  <div key={bean.id} className="relative flex min-w-0 flex-col">
                    {showMatch && (
                      <span className="pointer-events-none absolute top-2 right-2 z-10 inline-flex items-center gap-1 rounded-full bg-brand-green-dark/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-soft tabular-nums">
                        <Sparkles className="size-2.5" aria-hidden />
                        {match.matchPercent}% Match
                      </span>
                    )}
                    <BeanCard bean={bean} compact onSelect={setSelectedBean} />
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Leaf className="size-6" />}
              title="No matching coffee beans"
              description="Try another origin or clear your search filter to view all beans."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setOrigin('all');
                    setFlavorFilter(null);
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          )}

          <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl bg-linear-to-br from-brand-black via-brand-black to-brand-green-dark p-4 text-white shadow-soft sm:mt-16 sm:flex-row sm:items-center sm:gap-6 sm:rounded-3xl sm:p-10">
            <div>
              <p className="eyebrow text-emerald-300">Learn the craft</p>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                Want to learn how we dial in these beans?
              </h2>
              <p className="mt-2 max-w-xl text-sm text-white/75 sm:text-base">
                Join our hands-on barista training sessions or explore drinks brewed from these origins.
              </p>
            </div>
            <div className="flex w-full flex-wrap gap-3 sm:w-auto sm:shrink-0">
              <ButtonLink to="/inquiries?tab=training" className="flex-1 sm:flex-initial">
                Barista Training <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink to="/menu" variant="light" className="flex-1 sm:flex-initial">
                View Menu
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={selectedBean !== null}
        onClose={() => setSelectedBean(null)}
        title={selectedBean?.name ?? ''}
        subtitle={
          selectedBean
            ? [selectedBean.region, selectedBean.origin_country].filter(Boolean).join(', ')
            : undefined
        }
        maxWidthClass="sm:max-w-lg"
        bodyClassName="space-y-4"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSelectedBean(null)}>
              Close
            </Button>
            <ButtonLink to="/menu" size="sm">
              Explore Menu <ArrowRight className="size-3.5" aria-hidden />
            </ButtonLink>
          </>
        }
      >
        {selectedBean && (
          <>
            <div className="overflow-hidden rounded-2xl bg-ink-50/70 ring-1 ring-ink-100">
              <SmartImage
                src={assetUrl(selectedBean.image_url)}
                alt={selectedBean.name}
                kind="bean"
                label={selectedBean.origin_country}
                naturalAspect
              />
            </div>

            {selectedBean.is_featured && (
              <Badge tone="dark" className="w-fit">
                ★ Featured Origin
              </Badge>
            )}

            <div className="rounded-2xl bg-ink-50/70 p-3.5 ring-1 ring-ink-100">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:text-sm">
                {[selectedBean.region, selectedBean.origin_country].filter(Boolean).length > 0 && (
                  <>
                    <dt className="text-ink-500">Origin</dt>
                    <dd className="text-right font-medium text-brand-black">
                      {[selectedBean.region, selectedBean.origin_country].filter(Boolean).join(', ')}
                    </dd>
                  </>
                )}
                {selectedBean.processing_method && (
                  <>
                    <dt className="text-ink-500">Process</dt>
                    <dd className="text-right font-medium text-brand-black">
                      {selectedBean.processing_method}
                    </dd>
                  </>
                )}
                {selectedBean.elevation && (
                  <>
                    <dt className="text-ink-500">Elevation</dt>
                    <dd className="text-right font-medium text-brand-black">
                      {selectedBean.elevation}
                    </dd>
                  </>
                )}
                {selectedBean.variety && (
                  <>
                    <dt className="text-ink-500">Variety</dt>
                    <dd className="text-right font-medium text-brand-black">
                      {selectedBean.variety}
                    </dd>
                  </>
                )}
                {selectedBean.producer && (
                  <>
                    <dt className="text-ink-500">Roast / Producer</dt>
                    <dd className="text-right font-medium text-brand-black">
                      {selectedBean.producer}
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {selectedAnalysis.notes.length > 0 && (
              <div className="rounded-2xl border border-ink-100 bg-ink-50/60 p-3.5">
                <p className="mb-2.5 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                  Flavor Wheel Profile
                </p>
                <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-4">
                  <FlavorWheelSvg
                    mode="highlight"
                    interactive={false}
                    showAllFamilies={selectedAnalysis.hasExtendedFamily}
                    highlightedFamilies={selectedAnalysis.familyIds}
                    highlightedSubfamilies={selectedAnalysis.subfamilyIds}
                    sizeClassName="w-40 shrink-0 sm:w-44"
                  />
                  <div className="flex min-w-0 flex-1 flex-wrap justify-center gap-1.5 sm:justify-start">
                    {selectedAnalysis.notes.map((n, idx) => {
                      const fam = n.familyId ? getFlavorFamily(n.familyId) : undefined;
                      const dotColor = getDescriptorColor(n.descriptor ?? n.rawNote, fam?.color);
                      return (
                        <span
                          key={`${n.rawNote}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-2.5 py-1 text-xs font-semibold text-brand-black"
                        >
                          {fam && (
                            <span
                              className="size-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden
                            />
                          )}
                          {n.rawNote}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </Modal>
    </>
  );
}
