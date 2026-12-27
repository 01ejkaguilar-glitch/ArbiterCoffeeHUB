import { useEffect, useMemo, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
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
  const [active, setActive] = useState<Announcement | null>(null);

  const filtered = useMemo(
    () => (category === 'all' ? items : items.filter((a) => a.category === category)),
    [items, category],
  );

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
      />

      <section className="section">
        <div className="container-page">
          <div className="no-scrollbar mb-8 flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Filter updates">
            {CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                role="tab"
                aria-selected={category === c.value}
                onClick={() => setCategory(c.value)}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                  category === c.value
                    ? 'bg-brand-green-dark text-white shadow-soft'
                    : 'bg-ink-50 text-ink-700 hover:bg-leaf-50 hover:text-brand-green-dark',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-80 rounded-3xl" />)}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
                >
                  <SmartImage
                    src={assetUrl(item.featured_image)}
                    alt={item.title}
                    kind="news"
                    label={item.category}
                    className="aspect-[16/9] w-full"
                  />
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-3 text-xs">
                      <Badge className="capitalize">{item.category}</Badge>
                      <span className="text-ink-500">{formatDate(item.published_at ?? item.created_at)}</span>
                    </div>
                    <h2 className="mt-3 font-display text-xl font-bold text-brand-black">{item.title}</h2>
                    <p className="mt-2 flex-1 text-sm text-ink-500">{excerpt(item.content, 140)}</p>
                    <button
                      type="button"
                      onClick={() => setActive(item)}
                      className="mt-5 inline-flex min-h-11 items-center self-start text-sm font-semibold text-brand-green-dark hover:text-brand-green"
                    >
                      Read full story →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Megaphone className="size-6" />}
              title="No updates in this category yet"
              description="Check another tab or follow @arbitercoffee.ph on social media for daily stories."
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
            className="relative max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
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
            <div className="p-6 sm:p-8">
              <div className="flex items-center gap-3 text-xs">
                <Badge className="capitalize">{active.category}</Badge>
                <span className="text-ink-500">{formatDate(active.published_at ?? active.created_at)}</span>
              </div>
              <h2 id="announcement-modal-title" className="mt-3 font-display text-2xl font-bold sm:text-3xl">
                {active.title}
              </h2>
              <div className="mt-5 space-y-3 text-base leading-relaxed whitespace-pre-line text-ink-700">
                {active.content}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
