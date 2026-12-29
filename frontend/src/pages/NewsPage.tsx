import { useEffect, useMemo, useState } from 'react';
import { Check, Megaphone, Search, Share2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton, SmartImage } from '@/components/ui/primitives';
import { useAnnouncements } from '@/lib/queries';
import { assetUrl } from '@/lib/api';
import { cn, excerpt, formatDate } from '@/lib/utils';
import type { Announcement } from '@/types/api';

const CATEGORIES: Array<{ value: 'all' | Announcement['category']; label: string }> = [
  { value: 'all', label: 'All Updates' },
  { value: 'promo', label: 'Promos' },
  { value: 'event', label: 'Events' },
  { value: 'news', label: 'News' },
  { value: 'update', label: 'Updates' },
];

export default function NewsPage() {
  const { data: items = [], isLoading } = useAnnouncements(24);
  const [category, setCategory] = useState<'all' | Announcement['category']>('all');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<Announcement | null>(null);
  const [shared, setShared] = useState(false);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const item of items) {
      map[item.category] = (map[item.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (!q) return true;
      return a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q);
    });
  }, [items, category, search]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active]);

  const handleShare = async (item: Announcement) => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: excerpt(item.content, 120), url });
      } else {
        await navigator.clipboard.writeText(`${item.title} — ${url}`);
        setShared(true);
        window.setTimeout(() => setShared(false), 1800);
      }
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <Seo
        title="News & Promos"
        description="Latest announcements, seasonal menus, promos, and events at Arbiter Coffee Shop."
        path="/news"
      />

      <PageHero
        eyebrow="What's Brewing"
        title="News, events & promos"
        description="Stay up to date with seasonal releases, workshops, promos, and community gatherings."
      >
        <div className="relative mt-7 max-w-md sm:mt-8">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/60" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search news, promos, or events..."
            aria-label="Search announcements"
            className="h-12 w-full rounded-full border border-white/20 bg-white/10 pr-10 pl-11 text-sm text-white placeholder:text-white/60 backdrop-blur transition-colors focus:border-white focus:bg-white/15 focus:outline-none sm:text-base"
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

      <section className="section pt-5 sm:pt-12">
        <div className="container-page">
          <ScrollStrip fadeFrom="white" role="tablist" aria-label="Filter updates" className="mb-4 sm:mb-8" contentClassName="gap-1.5 pb-1.5 sm:gap-2 sm:pb-2">
            {CATEGORIES.map((c) => {
              const count = counts[c.value] ?? 0;
              const isSelected = category === c.value;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setCategory(c.value)}
                  className={cn(
                    'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
                    isSelected
                      ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                      : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                  )}
                >
                  {c.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      isSelected ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </ScrollStrip>

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-80 rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {filtered.map((item) => (
                <article
                  key={item.id}
                  onClick={() => setActive(item)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl"
                >
                  <div className="overflow-hidden">
                    <SmartImage
                      src={assetUrl(item.featured_image)}
                      alt={item.title}
                      kind="news"
                      label={item.category}
                      className="aspect-[16/9] w-full transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-3.5 sm:p-6">
                    <div className="flex items-center gap-3 text-xs">
                      <Badge className="capitalize">{item.category}</Badge>
                      <span className="text-ink-500">{formatDate(item.published_at ?? item.created_at)}</span>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-bold text-brand-black group-hover:text-brand-green-dark">
                      {item.title}
                    </h2>
                    <p className="mt-2 flex-1 text-sm text-ink-500">{excerpt(item.content, 140)}</p>
                    <span className="mt-4 inline-flex items-center text-sm font-semibold text-brand-green-dark">
                      Read full story →
                    </span>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Megaphone className="size-6" />}
              title="No updates found"
              description="Try clearing your search or checking another tab for daily stories."
              action={
                (search || category !== 'all') ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setCategory('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      </section>

      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/60 p-4 backdrop-blur-sm"
          onClick={() => setActive(null)}
        >
          <div
            className="relative max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActive(null)}
              aria-label="Close announcement"
              className="absolute top-4 right-4 z-10 flex size-10 items-center justify-center rounded-full bg-white/90 text-brand-black shadow-soft hover:bg-white"
            >
              <X className="size-5" />
            </button>
            <SmartImage
              src={assetUrl(active.featured_image)}
              alt={active.title}
              kind="news"
              label={active.category}
              className="aspect-[16/9] w-full"
            />
            <div className="p-4 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <Badge className="capitalize">{active.category}</Badge>
                  <span className="text-ink-500">{formatDate(active.published_at ?? active.created_at)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleShare(active)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-ink-200 px-3 text-xs font-semibold text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark"
                >
                  {shared ? <Check className="size-3.5 text-brand-green-dark" /> : <Share2 className="size-3.5" />}
                  {shared ? 'Copied' : 'Share'}
                </button>
              </div>
              <h2 id="announcement-modal-title" className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                {active.title}
              </h2>
              <div className="mt-5 space-y-3 text-sm leading-relaxed whitespace-pre-line text-ink-700 sm:text-base">
                {active.content}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
