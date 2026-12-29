import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Megaphone, Search, Share2, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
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
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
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

  const activeImages = useMemo(
    () =>
      active
        ? getAnnouncementImages(active)
            .map((u) => assetUrl(u))
            .filter((u): u is string => Boolean(u))
        : [],
    [active],
  );

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIndex !== null) {
          setLightboxIndex(null);
        } else {
          setActive(null);
        }
      } else if (lightboxIndex !== null && activeImages.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % activeImages.length));
        } else if (e.key === 'ArrowLeft') {
          setLightboxIndex((prev) =>
            prev === null ? 0 : (prev - 1 + activeImages.length) % activeImages.length,
          );
        }
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [active, lightboxIndex, activeImages.length]);

  const openArticle = (item: Announcement) => {
    setLightboxIndex(null);
    setActive(item);
  };

  const closeArticle = () => {
    setLightboxIndex(null);
    setActive(null);
  };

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
        <div className="relative mt-4 max-w-md sm:mt-8">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/60 sm:left-4 sm:size-5"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search news, promos, or events..."
            aria-label="Search announcements"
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
      </PageHero>

      <section className="section pt-5 sm:pt-12">
        <div className="container-page">
          <ScrollStrip
            fadeFrom="white"
            role="tablist"
            aria-label="Filter updates"
            className="mb-3 sm:mb-7"
            contentClassName="gap-1.5 pb-1 sm:gap-2 sm:pb-2"
          >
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
                    'inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:min-h-11 sm:px-5 sm:text-sm',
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
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-2xl sm:h-72 sm:rounded-3xl" />
              ))}
            </div>
          ) : filtered.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {filtered.map((item) => {
                const imgs = getAnnouncementImages(item)
                  .map((u) => assetUrl(u))
                  .filter((u): u is string => Boolean(u));

                // Case 1: No uploaded photos — compact editorial card (no empty placeholder box)
                if (imgs.length === 0) {
                  return (
                    <article
                      key={item.id}
                      onClick={() => openArticle(item)}
                      className="group flex cursor-pointer flex-col rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl sm:p-5"
                    >
                      <div className="flex items-center gap-2 text-[11px] sm:text-xs">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-brand-green-dark">
                          <Megaphone className="size-3" aria-hidden />
                        </span>
                        <Badge className="px-2 py-0.5 text-[10px] capitalize sm:px-2.5 sm:text-[11px]">
                          {item.category}
                        </Badge>
                        <span className="text-ink-500">
                          {formatDate(item.published_at ?? item.created_at)}
                        </span>
                      </div>
                      <h2 className="mt-2 line-clamp-2 font-display text-base font-bold leading-snug text-brand-black group-hover:text-brand-green-dark sm:text-lg">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 flex-1 text-xs text-ink-500 sm:text-sm">
                        {excerpt(item.content, 140)}
                      </p>
                      <span className="mt-2.5 inline-flex items-center text-xs font-semibold text-brand-green-dark sm:mt-3 sm:text-sm">
                        Read full story →
                      </span>
                    </article>
                  );
                }

                // Case 2: Single photo — horizontal compact row on mobile, stacked card on sm+
                if (imgs.length === 1) {
                  return (
                    <article
                      key={item.id}
                      onClick={() => openArticle(item)}
                      className="group flex cursor-pointer flex-row items-start gap-3 overflow-hidden rounded-2xl border border-ink-100 bg-white p-3 shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:flex-col sm:gap-0 sm:rounded-3xl sm:p-0"
                    >
                      <div className="hidden w-full overflow-hidden sm:block">
                        <img
                          src={imgs[0]}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col sm:w-full sm:p-5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
                          <Badge className="px-2 py-0.5 text-[10px] capitalize sm:px-2.5 sm:text-[11px]">
                            {item.category}
                          </Badge>
                          <span className="text-ink-500">
                            {formatDate(item.published_at ?? item.created_at)}
                          </span>
                        </div>
                        <h2 className="mt-1.5 line-clamp-2 font-display text-sm font-bold leading-snug text-brand-black group-hover:text-brand-green-dark sm:mt-2 sm:text-lg">
                          {item.title}
                        </h2>
                        <p className="mt-1 line-clamp-2 flex-1 text-xs text-ink-500 sm:mt-1.5 sm:text-sm">
                          {excerpt(item.content, 140)}
                        </p>
                        <span className="mt-2 inline-flex items-center text-xs font-semibold text-brand-green-dark sm:mt-3 sm:text-sm">
                          <span className="sm:hidden">Read →</span>
                          <span className="hidden sm:inline">Read full story →</span>
                        </span>
                      </div>

                      <img
                        src={imgs[0]}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="size-22 shrink-0 rounded-xl object-cover sm:hidden"
                      />
                    </article>
                  );
                }

                // Case 3: Multiple photos — Facebook-style collage layout
                return (
                  <article
                    key={item.id}
                    onClick={() => openArticle(item)}
                    className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl"
                  >
                    <AnnouncementMedia
                      images={imgs}
                      layout={item.layout ?? 'classic'}
                      alt={item.title}
                      compact
                    />
                    <div className="flex flex-1 flex-col p-3 sm:p-5">
                      <div className="flex items-center gap-2 text-[11px] sm:text-xs">
                        <Badge className="px-2 py-0.5 text-[10px] capitalize sm:px-2.5 sm:text-[11px]">
                          {item.category}
                        </Badge>
                        <span className="text-ink-500">
                          {formatDate(item.published_at ?? item.created_at)}
                        </span>
                      </div>
                      <h2 className="mt-2 line-clamp-2 font-display text-base font-bold leading-snug text-brand-black group-hover:text-brand-green-dark sm:text-lg">
                        {item.title}
                      </h2>
                      <p className="mt-1.5 line-clamp-2 flex-1 text-xs text-ink-500 sm:text-sm">
                        {excerpt(item.content, 140)}
                      </p>
                      <span className="mt-2.5 inline-flex items-center text-xs font-semibold text-brand-green-dark sm:mt-3 sm:text-sm">
                        Read full story →
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Megaphone className="size-6" />}
              title="No updates found"
              description="Try clearing your search or checking another tab for daily stories."
              action={
                search || category !== 'all' ? (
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

      {/* Reader Modal (mobile bottom-sheet) */}
      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="announcement-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-brand-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={closeArticle}
        >
          <div
            className="relative max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeArticle}
              aria-label="Close announcement"
              className="absolute top-3 right-3 z-10 flex size-9 items-center justify-center rounded-full bg-white/90 text-brand-black shadow-soft hover:bg-white sm:top-4 sm:right-4 sm:size-10"
            >
              <X className="size-4 sm:size-5" />
            </button>

            {activeImages.length > 0 && (
              <AnnouncementMedia
                images={activeImages}
                layout={active.layout ?? 'classic'}
                alt={active.title}
                onImageClick={(idx) => setLightboxIndex(idx)}
              />
            )}

            <div className={cn('p-4 pb-safe sm:p-8', activeImages.length === 0 && 'pt-5 sm:pt-7')}>
              <div className={cn('flex flex-wrap items-center justify-between gap-2.5', activeImages.length === 0 && 'pr-10')}>
                <div className="flex items-center gap-2 text-xs">
                  <Badge className="capitalize">{active.category}</Badge>
                  <span className="text-ink-500">
                    {formatDate(active.published_at ?? active.created_at)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleShare(active)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-ink-200 px-3 text-xs font-semibold text-ink-700 hover:border-brand-green-dark hover:text-brand-green-dark sm:min-h-9"
                >
                  {shared ? <Check className="size-3.5 text-brand-green-dark" /> : <Share2 className="size-3.5" />}
                  {shared ? 'Copied' : 'Share'}
                </button>
              </div>
              <h2
                id="announcement-modal-title"
                className="mt-3 font-display text-xl font-bold leading-snug text-brand-black sm:text-3xl"
              >
                {active.title}
              </h2>
              <div className="mt-4 space-y-3 text-sm leading-relaxed whitespace-pre-line text-ink-700 sm:mt-5 sm:text-base">
                {active.content}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Photo Lightbox */}
      {active && lightboxIndex !== null && activeImages[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${lightboxIndex + 1} of ${activeImages.length}`}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-brand-black/95 p-4"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close photo viewer"
            className="absolute top-4 right-4 z-10 flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="size-5" />
          </button>

          {activeImages.length > 1 && (
            <span className="absolute top-5 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white tabular-nums">
              {lightboxIndex + 1} / {activeImages.length}
            </span>
          )}

          {activeImages.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((lightboxIndex - 1 + activeImages.length) % activeImages.length);
              }}
              className="absolute left-3 flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:left-6 sm:size-11"
            >
              <ChevronLeft className="size-5 sm:size-6" />
            </button>
          )}

          <img
            src={activeImages[lightboxIndex]}
            alt={`${active.title} — photo ${lightboxIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86dvh] max-w-full rounded-xl object-contain"
          />

          {activeImages.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxIndex((lightboxIndex + 1) % activeImages.length);
              }}
              className="absolute right-3 flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:right-6 sm:size-11"
            >
              <ChevronRight className="size-5 sm:size-6" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
