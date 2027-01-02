import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Coffee, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { ProductCard } from '@/components/Cards';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCategories, useContactInfo, useProducts } from '@/lib/queries';
import { useCustomerProfile } from '@/lib/customerQueries';
import { useAuth } from '@/context/AuthContext';
import { DEFAULT_CONTACT } from '@/config/brand';
import { DEFAULT_COMBO_SET_CONFIG, isStandaloneComboDummy } from '@/lib/comboSet';
import {
  hasConfiguredTasteProfile,
  scoreProductAgainstTastePreferences,
  type CustomerTastePrefs,
} from '@/lib/flavorWheel';
import { cn, formatPrice } from '@/lib/utils';

type SortOption = 'name-asc' | 'price-asc' | 'price-desc';

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'name-asc', label: 'A–Z' },
  { value: 'price-asc', label: 'Price ↑' },
  { value: 'price-desc', label: 'Price ↓' },
];

export default function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get('q') ?? '';
  const initialCat = searchParams.get('category');

  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(
    initialCat ? Number(initialCat) || undefined : undefined,
  );
  const [availableOnly, setAvailableOnly] = useState(false);
  const [palateOnly, setPalateOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>('name-asc');

  const { isAuthenticated } = useAuth();
  const { data: customerProfile } = useCustomerProfile();
  const tastePrefs = (customerProfile?.taste_preferences ?? null) as CustomerTastePrefs | null;
  const hasTaste = isAuthenticated && hasConfiguredTasteProfile(tastePrefs);

  const { data: categories = [], isLoading: loadingCats } = useCategories();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const comboCfg = contact.combo_set ?? DEFAULT_COMBO_SET_CONFIG;
  const { data: products = [], isLoading: loadingProducts } = useProducts({
    category_id: selectedCategory,
    search: search.trim() || undefined,
  });

  // Sync URL query params (browser Back/Forward or deep links while already on /menu)
  useEffect(() => {
    const paramCat = searchParams.get('category');
    const parsedCat = paramCat ? Number(paramCat) || undefined : undefined;
    setSelectedCategory((prev) => (prev === parsedCat ? prev : parsedCat));

    const paramQ = searchParams.get('q') ?? '';
    setSearch((prev) => (prev === paramQ ? prev : paramQ));
  }, [searchParams]);

  const handleCategoryChange = (catId?: number) => {
    setSelectedCategory(catId);
    const next = new URLSearchParams(searchParams);
    if (catId) next.set('category', String(catId));
    else next.delete('category');
    setSearchParams(next, { replace: true });
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set('q', value);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    let list = availableOnly ? products.filter((p) => Boolean(p.is_available)) : [...products];
    if (comboCfg.enabled) {
      list = list.filter((p) => !isStandaloneComboDummy(p));
    }
    if (palateOnly && hasTaste && tastePrefs) {
      const scored = list
        .map((p) => ({ p, score: scoreProductAgainstTastePreferences(p, tastePrefs).score }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      return scored.map((entry) => entry.p);
    }
    if (sort === 'name-asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'price-asc') {
      list.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sort === 'price-desc') {
      list.sort((a, b) => Number(b.price) - Number(a.price));
    }
    return list;
  }, [products, availableOnly, palateOnly, hasTaste, tastePrefs, sort, comboCfg.enabled]);

  const activeFilterCount =
    (selectedCategory !== undefined ? 1 : 0) +
    (search.trim() ? 1 : 0) +
    (availableOnly ? 1 : 0) +
    (palateOnly ? 1 : 0) +
    (sort !== 'name-asc' ? 1 : 0);

  const selectedCategoryName = categories.find((c) => c.id === selectedCategory)?.name;
  const eligibleComboCategories = useMemo(
    () =>
      categories.filter((c) => {
        if (comboCfg.eligible_category_ids.includes(c.id)) return true;
        return comboCfg.eligible_category_names.some(
          (n) => n.trim().toLowerCase() === c.name.trim().toLowerCase(),
        );
      }),
    [categories, comboCfg.eligible_category_ids, comboCfg.eligible_category_names],
  );
  const showComboPromo =
    comboCfg.enabled &&
    comboCfg.drink_options.length > 0 &&
    (selectedCategory === undefined ||
      eligibleComboCategories.some((c) => c.id === selectedCategory));

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory(undefined);
    setAvailableOnly(false);
    setPalateOnly(false);
    setSort('name-asc');
    setSearchParams({}, { replace: true });
  };

  return (
    <>
      <Seo
        title="Menu"
        description="Browse Arbiter Coffee Shop's full menu of espresso, cold brews, signature drinks, and freshly prepared food in Bongabong, Oriental Mindoro."
        path="/menu"
      />

      <PageHero
        eyebrow="Freshly Prepared"
        title="Our Menu"
        description="Handcrafted espresso, cold brews, non-coffee favorites, and bites made fresh to order."
      >
        <div className="mt-4 flex flex-col gap-2.5 sm:mt-8 sm:flex-row sm:items-center sm:gap-4">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/60 sm:left-4 sm:size-5" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search drinks, pastries, beans..."
              aria-label="Search menu"
              className="h-10 w-full rounded-full border border-white/20 bg-white/10 pr-9 pl-10 text-sm text-white placeholder:text-white/60 backdrop-blur transition-colors focus:border-white focus:bg-white/15 focus:outline-none sm:h-12 sm:pr-10 sm:pl-11 sm:text-base"
            />
            {search && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <OpenStatusBadge variant="glass" className="self-start sm:self-auto" />
        </div>
      </PageHero>

      <div className="sticky top-[calc(3.5rem+var(--header-top-offset,env(safe-area-inset-top)))] z-20 border-b border-ink-100 bg-white/95 backdrop-blur-md lg:top-[calc(5rem+var(--header-top-offset,env(safe-area-inset-top)))]">
        <div className="container-page py-2 sm:py-3">
          <ScrollStrip fadeFrom="white" role="tablist" aria-label="Menu categories" contentClassName="gap-1.5 py-0.5 sm:gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === undefined}
              onClick={() => handleCategoryChange(undefined)}
              className={cn(
                'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
                selectedCategory === undefined
                  ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                  : 'border-ink-100 bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
              )}
            >
              All Items
            </button>
            {loadingCats
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full sm:h-11" />)
              : categories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleCategoryChange(cat.id)}
                      className={cn(
                        'min-h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
                        active
                          ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                          : 'border-ink-100 bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                      )}
                    >
                      {cat.name}
                    </button>
                  );
                })}
          </ScrollStrip>
        </div>
      </div>

      <section className="section pt-4 sm:pt-10">
        <div className="container-page">
          {/* Toolbar */}
          <div className="mb-4 flex flex-col gap-2 sm:mb-8 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone="green">Dine-in · Take-out · Delivery</Badge>
              <span className="text-xs font-medium text-ink-500 tabular-nums sm:text-sm">
                {loadingProducts ? 'Loading menu...' : `${filtered.length} ${filtered.length === 1 ? 'item' : 'items'}`}
              </span>
              {selectedCategoryName && (
                <button
                  type="button"
                  onClick={() => handleCategoryChange(undefined)}
                  className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700 hover:bg-ink-200"
                >
                  {selectedCategoryName} <X className="size-3" aria-hidden />
                </button>
              )}
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-brand-green-dark underline-offset-2 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {hasTaste && (
                <button
                  type="button"
                  aria-pressed={palateOnly}
                  onClick={() => setPalateOnly((v) => !v)}
                  className={cn(
                    'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3.5 sm:text-sm',
                    palateOnly
                      ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                      : 'border-brand-green/35 bg-leaf-50/70 text-brand-green-dark hover:border-brand-green-dark',
                  )}
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  For Your Palate
                </button>
              )}

              <button
                type="button"
                aria-pressed={availableOnly}
                onClick={() => setAvailableOnly((v) => !v)}
                className={cn(
                  'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-10 sm:px-3.5 sm:text-sm',
                  availableOnly
                    ? 'border-brand-green-dark bg-leaf-50 text-brand-green-dark'
                    : 'border-ink-200 bg-white text-ink-700 hover:border-brand-green-dark',
                )}
              >
                {availableOnly && <Check className="size-3.5" aria-hidden />}
                Available only
              </button>

              <div className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-ink-50 p-1">
                <SlidersHorizontal className="mr-1 ml-2 size-3.5 text-ink-400" aria-hidden />
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSort(opt.value)}
                    className={cn(
                      'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                      sort === opt.value
                        ? 'bg-white text-brand-black shadow-xs'
                        : 'text-ink-500 hover:text-brand-black',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {showComboPromo && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-brand-green/25 bg-leaf-50/80 px-3.5 py-2.5 text-xs text-ink-700 sm:mb-6 sm:px-4 sm:py-3 sm:text-sm">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white">
                  <Sparkles className="size-4" aria-hidden />
                </span>
                <p className="leading-snug">
                  <strong className="text-brand-green-dark">
                    Combo Set Add-On (+{formatPrice(comboCfg.addon_price)}):
                  </strong>{' '}
                  Upgrade any eligible bowl or noodle with <strong>{comboCfg.included_soup}</strong>{' '}
                  and a <strong>{comboCfg.drink_size_label}</strong> drink right on the item page or in your cart.
                </p>
              </div>
              {eligibleComboCategories.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {eligibleComboCategories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleCategoryChange(cat.id)}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        selectedCategory === cat.id
                          ? 'border-brand-green-dark bg-brand-green-dark text-white'
                          : 'border-brand-green/30 bg-white text-brand-green-dark hover:bg-leaf-100',
                      )}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {loadingProducts ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-3/4 rounded-2xl sm:rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {filtered.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Coffee className="size-6" />}
              title="No matching items found"
              description="Try adjusting your search or clearing the active category and availability filters."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          )}
        </div>
      </section>
    </>
  );
}
