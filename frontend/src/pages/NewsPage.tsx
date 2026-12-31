import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Megaphone, Pin, Search, Share2, Sparkles, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { useAnnouncements } from '@/lib/queries';
import { ANNOUNCEMENT_CATEGORY_META, announcementPermalink } from '@/lib/announcements';
import { assetUrl, getData } from '@/lib/api';
import { cn, excerpt, formatDate } from '@/lib/utils';
import type { Announcement } from '@/types/api';

const CATEGORIES: Array<{ value: 'all' | Announcement['category']; label: string }> = [
  { value: 'all', label: 'All Updates' },
  { value: 'promo', label: 'Promos' },
  { value: 'event', label: 'Events' },
  { value: 'news', label: 'News' },
  { value: 'update', label: 'Updates' },
];

function resolveImages(item: Announcement): string[] {
  return getAnnouncementImages(item)
    .map((u) => assetUrl(u))
    .filter((u): u is string => Boolean(u));
}

function CategoryPill({ category }: { category: Announcement['category'] }) {
  const meta = ANNOUNCEMENT_CATEGORY_META[category] ?? ANNOUNCEMENT_CATEGORY_META.update;
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset sm:text-[11px]',
        meta.badgeClass,
      )}
    >
      {meta.label}
    </span>
  );
}

export default function NewsPage() {
  const { data: items = [], isLoading } = useAnnouncements(24);
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = useState<'all' | Announcement['category']>('all');
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<Announcement | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [shared, setShared] = useState(false);

  const postParam = searchParams.get('post');

  useEffect(() => {
    if (!postParam) return;
    const id = Number(postParam);
    if (!Number.isInteger(id) || id <= 0) return;
    if (active?.id === id) return;

    const match = items.find((a) => a.id === id);
    if (match) {
      setLightboxIndex(null);
      setActive(match);
      return;
    }

    if (isLoading) return;

    let cancelled = false;
    void getData<Announcement>(`/announcements/${id}`)
      .then((fetched) => {
        if (!cancelled && fetched && fetched.id) {
          setLightboxIndex(null);
          setActive(fetched);
        }
      })
      .catch(() => {
        /* ignore 404 or expired deep link */
      });

    return () => {
      cancelled = true;
    };
  }, [postParam, items, isLoading, active?.id]);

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

  const showLead = category === 'all' && !search.trim() && filtered.length > 0;
  const lead = showLead ? filtered[0] : null;
  const gridItems = showLead ? filtered.slice(1) : filtered;

  const activeImages = useMemo(
    () => (active ? resolveImages(active) : []),
    [active],
  );

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxIndex !== null) {
          setLightboxIndex(null);
        } else {
          setLightboxIndex(null);
          setActive(null);
          const next = new URLSearchParams(searchParams);
          next.delete('post');
          setSearchParams(next, { replace: true });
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
  }, [active, lightboxIndex, activeImages.length, searchParams, setSearchParams]);

  const openArticle = (item: Announcement) => {
    setLightboxIndex(null);
    setActive(item);
    const next = new URLSearchParams(searchParams);
    next.set('post', String(item.id));
    setSearchParams(next, { replace: true });
  };

  const closeArticle = () => {
    setLightboxIndex(null);
    setActive(null);
    if (searchParams.has('post')) {
      const next = new URLSearchParams(searchParams);
      next.delete('post');
      setSearchParams(next, { replace: true });
    }
  };

  const handleShare = async (item: Announcement) => {
    const url = `${window.location.origin}${announcementPermalink(item.id)}`;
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
            className="mb-4 sm:mb-7"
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
            <div className="space-y-6">
              <Skeleton className="h-64 rounded-3xl" />
              <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-72 rounded-3xl" />
                ))}
              </div>
            </div>
          ) : filtered.length > 0 ? (
            <>
              {/* Featured / Pinned Lead Story */}
              {lead && (() => {
                const leadImgs = resolveImages(lead);
                const leadMeta = ANNOUNCEMENT_CATEGORY_META[lead.category] ?? ANNOUNCEMENT_CATEGORY_META.update;
                return (
                  <article
                    onClick={() => openArticle(lead)}
                    className={cn(
                      'group mb-6 cursor-pointer overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:mb-8 sm:rounded-3xl',
                      leadImgs.length > 0 && 'lg:grid lg:grid-cols-12',
                    )}
                  >
                    {leadImgs.length > 0 ? (
                      <div className="lg:col-span-7">
                        <AnnouncementMedia
                          images={leadImgs}
                          layout={lead.layout ?? 'classic'}
                          alt={lead.title}
                          compact
                          compactAspectClass="aspect-16/10 lg:aspect-auto lg:h-full lg:min-h-72"
                        />
                      </div>
                    ) : (
                      <div className={cn('h-1.5 w-full', leadMeta.accentBarClass)} aria-hidden />
                    )}

                    <div
                      className={cn(
                        'flex flex-col justify-center p-5 sm:p-7 lg:p-8',
                        leadImgs.length > 0 && 'lg:col-span-5',
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                        {lead.is_pinned ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 sm:text-[11px]">
                            <Pin className="size-3 fill-amber-600 text-amber-700" aria-hidden />
                            Pinned
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-brand-black px-2.5 py-0.5 text-[10px] font-semibold text-white sm:text-[11px]">
                            Latest
                          </span>
                        )}
                        <CategoryPill category={lead.category} />
                        {lead.audience === 'vip_only' && (
                          <Badge tone="dark" className="gap-1 border-[#d9b15e]/40 text-[#f3d88e]">
                            <Sparkles className="size-3" aria-hidden />
                            VIP Exclusive
                          </Badge>
                        )}
                        <span className="text-ink-500">
                          {formatDate(lead.published_at ?? lead.created_at)}
                        </span>
                      </div>

                      <h2 className="mt-3 font-display text-xl font-bold leading-snug text-brand-black group-hover:text-brand-green-dark sm:text-2xl lg:text-3xl">
                        {lead.title}
                      </h2>
                      <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink-600 sm:line-clamp-4 sm:text-base">
                        {excerpt(lead.content, 240)}
                      </p>
                      <span className="mt-4 inline-flex items-center text-sm font-semibold text-brand-green-dark">
                        Read full story →
                      </span>
                    </div>
                  </article>
                );
              })()}

              {/* Uniform Card Grid */}
              {gridItems.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                  {gridItems.map((item) => {
                    const imgs = resolveImages(item);
                    const meta = ANNOUNCEMENT_CATEGORY_META[item.category] ?? ANNOUNCEMENT_CATEGORY_META.update;

                    return (
                      <article
                        key={item.id}
                        onClick={() => openArticle(item)}
                        className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl"
                      >
                        {imgs.length > 0 ? (
                          <AnnouncementMedia
                            images={imgs}
                            layout={item.layout ?? 'classic'}
                            alt={item.title}
                            compact
                          />
                        ) : (
                          <div className={cn('h-1.5 w-full shrink-0', meta.accentBarClass)} aria-hidden />
                        )}

                        <div className="flex flex-1 flex-col p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
                            {imgs.length === 0 && (
                              <span
                                className={cn(
                                  'flex size-6 shrink-0 items-center justify-center rounded-full',
                                  meta.iconBgClass,
                                )}
                              >
                                <Megaphone className="size-3" aria-hidden />
                              </span>
                            )}
                            {item.is_pinned && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                                Pinned
                              </span>
                            )}
                            <CategoryPill category={item.category} />
                            {item.audience === 'vip_only' && (
                              <Badge tone="dark" className="gap-1 border-[#d9b15e]/40 text-[#f3d88e]">
                                <Sparkles className="size-2.5" aria-hidden />
                                VIP
                              </Badge>
                            )}
                            <span className="text-ink-500">
                              {formatDate(item.published_at ?? item.created_at)}
                            </span>
                          </div>

                          <h2 className="mt-2.5 line-clamp-2 font-display text-base font-bold leading-snug text-brand-black group-hover:text-brand-green-dark sm:text-lg">
                            {item.title}
                          </h2>
                          <p
                            className={cn(
                              'mt-1.5 flex-1 text-xs leading-relaxed text-ink-500 sm:text-sm',
                              imgs.length > 0 ? 'line-clamp-2' : 'line-clamp-4',
                            )}
                          >
                            {excerpt(item.content, imgs.length > 0 ? 140 : 220)}
                          </p>
                          <span className="mt-3 inline-flex items-center text-xs font-semibold text-brand-green-dark sm:text-sm">
                            Read full story →
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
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
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {active.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                      <Pin className="size-3 fill-amber-600 text-amber-700" aria-hidden />
                      Pinned
                    </span>
                  )}
                  <CategoryPill category={active.category} />
                  {active.audience === 'vip_only' && (
                    <Badge tone="dark" className="gap-1 border-[#d9b15e]/40 text-[#f3d88e]">
                      <Sparkles className="size-3" aria-hidden />
                      VIP Exclusive
                    </Badge>
                  )}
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
          className="fixed inset-0 z-60 flex items-center justify-center bg-brand-black/95 p-4"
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
