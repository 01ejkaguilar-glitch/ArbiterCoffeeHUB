import { useMemo, useState } from 'react';
import { ArrowRight, Leaf, Search, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { BeanCard } from '@/components/Cards';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCoffeeBeans } from '@/lib/queries';
import { cn } from '@/lib/utils';

export default function BeansPage() {
  const { data: beans = [], isLoading } = useCoffeeBeans();
  const [search, setSearch] = useState('');
  const [origin, setOrigin] = useState<string>('all');

  const originCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of beans) {
      if (b.origin_country) {
        map.set(b.origin_country, (map.get(b.origin_country) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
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
            <div className="mb-4 flex flex-col gap-2 sm:mb-8 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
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
                <Badge tone="muted" className="w-fit shrink-0 tabular-nums">
                  Showing {filtered.length} of {beans.length}
                </Badge>
              )}
            </div>
          )}

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-96 rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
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
    </>
  );
}
