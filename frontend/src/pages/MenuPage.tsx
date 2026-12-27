import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Coffee, Search, SlidersHorizontal, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { ProductCard } from '@/components/Cards';
import { Button } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCategories, useProducts } from '@/lib/queries';
import { cn } from '@/lib/utils';

type SortOption = 'name-asc' | 'price-asc' | 'price-desc';

export default function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get('q') ?? '';
  const initialCat = searchParams.get('category');

  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(
    initialCat ? Number(initialCat) || undefined : undefined,
  );
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>('name-asc');

  const { data: categories = [], isLoading: loadingCats } = useCategories();
  const { data: products = [], isLoading: loadingProducts } = useProducts({
    category_id: selectedCategory,
    search: search.trim() || undefined,
  });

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
    if (sort === 'name-asc') {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'price-asc') {
      list.sort((a, b) => Number(a.price) - Number(b.price));
    } else if (sort === 'price-desc') {
      list.sort((a, b) => Number(b.price) - Number(a.price));
    }
    return list;
  }, [products, availableOnly, sort]);

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory(undefined);
    setAvailableOnly(false);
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
        <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="relative max-w-md flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/60" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search drinks, pastries, beans..."
              aria-label="Search menu"
              className="h-12 w-full rounded-full border border-white/20 bg-white/10 pr-10 pl-11 text-white placeholder:text-white/60 backdrop-blur transition-colors focus:border-white focus:bg-white/15 focus:outline-none"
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

      <div className="sticky top-16 z-20 border-b border-ink-100 bg-white/95 backdrop-blur-md lg:top-20">
        <div className="container-page py-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-1" role="tablist" aria-label="Menu categories">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === undefined}
              onClick={() => handleCategoryChange(undefined)}
              className={cn(
                'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                selectedCategory === undefined
                  ? 'bg-brand-green-dark text-white shadow-soft'
                  : 'bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
              )}
            >
              All Items
            </button>
            {loadingCats
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full" />)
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
                        'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                        active
                          ? 'bg-brand-green-dark text-white shadow-soft'
                          : 'bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                      )}
                    >
                      {cat.name}
                    </button>
                  );
                })}
          </div>
        </div>
      </div>

      <section className="section pt-8 sm:pt-10">
        <div className="container-page">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone="green">Dine-in · Take-out · Delivery</Badge>
              <span className="text-sm text-ink-500">
                {loadingProducts ? 'Loading menu...' : `${filtered.length} ${filtered.length === 1 ? 'item' : 'items'}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-ink-200 px-4 text-sm font-medium text-ink-700 select-none hover:border-brand-green-dark">
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="size-4 accent-brand-green-dark"
                />
                Available only
              </label>

              <div className="flex items-center gap-2">
                <SlidersHorizontal className="size-4 text-ink-500" aria-hidden />
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOption)}
                  aria-label="Sort menu items"
                  className="h-11 rounded-full border border-ink-200 bg-white px-4 text-sm font-medium text-brand-black focus:border-brand-green-dark focus:outline-none"
                >
                  <option value="name-asc">Name: A to Z</option>
                  <option value="price-asc">Price: Low to High</option>
                  <option value="price-desc">Price: High to Low</option>
                </select>
              </div>
            </div>
          </div>

          {loadingProducts ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="aspect-3/4 rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
