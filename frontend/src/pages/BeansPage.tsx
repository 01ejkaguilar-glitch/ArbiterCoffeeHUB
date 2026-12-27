import { useMemo, useState } from 'react';
import { ArrowRight, Leaf, Search, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { BeanCard } from '@/components/Cards';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCoffeeBeans } from '@/lib/queries';
import { cn } from '@/lib/utils';

export default function BeansPage() {
  const { data: beans = [], isLoading } = useCoffeeBeans();
  const [search, setSearch] = useState('');
  const [origin, setOrigin] = useState<string>('all');

  const origins = useMemo(() => {
    const set = new Set<string>();
    for (const b of beans) {
      if (b.origin_country) set.add(b.origin_country);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [beans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return beans.filter((b) => {
      if (origin !== 'all' && b.origin_country !== origin) return false;
      if (!q) return true;
      return [b.name, b.origin_country, b.region, b.tasting_notes, b.processing_method, b.variety]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [beans, origin, search]);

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
        <div className="relative mt-8 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/60" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by origin, tasting note, or process..."
            aria-label="Search coffee beans"
            className="h-12 w-full rounded-full border border-white/20 bg-white/10 pr-10 pl-11 text-white placeholder:text-white/60 backdrop-blur transition-colors focus:border-white focus:bg-white/15 focus:outline-none"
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
      </PageHero>

      <section className="section">
        <div className="container-page">
          {origins.length > 0 && (
            <div className="no-scrollbar mb-8 flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Filter by origin country">
              <button
                type="button"
                role="tab"
                aria-selected={origin === 'all'}
                onClick={() => setOrigin('all')}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                  origin === 'all'
                    ? 'bg-brand-green-dark text-white shadow-soft'
                    : 'bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                )}
              >
                All Origins
              </button>
              {origins.map((country) => (
                <button
                  key={country}
                  type="button"
                  role="tab"
                  aria-selected={origin === country}
                  onClick={() => setOrigin(country)}
                  className={cn(
                    'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                    origin === country
                      ? 'bg-brand-green-dark text-white shadow-soft'
                      : 'bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                  )}
                >
                  {country}
                </button>
              ))}
            </div>
          )}

          {isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-96 rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((bean) => (
                <BeanCard key={bean.id} bean={bean} />
              ))}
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
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          )}

          <div className="mt-16 flex flex-col items-start justify-between gap-6 rounded-3xl bg-brand-black p-8 text-white sm:flex-row sm:items-center sm:p-10">
            <div>
              <p className="eyebrow text-brand-green">Learn the craft</p>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Want to learn how we dial in these beans?</h2>
              <p className="mt-2 max-w-xl text-white/70">
                Join our hands-on barista training sessions or explore drinks brewed from these origins.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink to="/inquiries?tab=training">
                Barista Training <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink to="/menu" variant="light">
                View Menu
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
