import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, LayoutList, Sparkles, SlidersHorizontal } from 'lucide-react';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton, SmartImage } from '@/components/ui/primitives';
import { MILESTONE_CATEGORY_META } from '@/data/brandStory';
import { assetUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { MilestoneCategory, TimelineEntry } from '@/types/api';

function getDateLabel(entry: TimelineEntry): string {
  if (entry.date_label && entry.date_label.trim()) return entry.date_label.trim();
  if ('dateLabel' in entry && typeof entry.dateLabel === 'string' && entry.dateLabel.trim()) {
    return entry.dateLabel.trim();
  }
  return String(entry.year);
}

function getCategoryMeta(category?: string | null) {
  if (!category) return null;
  return MILESTONE_CATEGORY_META[category as MilestoneCategory] ?? null;
}

function formatChapterNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

export function MilestonesTimeline({
  entries,
  loading = false,
}: {
  entries: TimelineEntry[];
  loading?: boolean;
}) {
  const [mode, setMode] = useState<'interactive' | 'all'>('interactive');
  const [activeIndex, setActiveIndex] = useState(0);
  const pillRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (activeIndex >= entries.length && entries.length > 0) {
      setActiveIndex(entries.length - 1);
    }
  }, [entries.length, activeIndex]);

  useEffect(() => {
    if (mode !== 'interactive') return;
    const pill = pillRefs.current[activeIndex];
    if (pill && typeof pill.scrollIntoView === 'function') {
      pill.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeIndex, mode]);

  if (loading && entries.length === 0) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full rounded-full" />
        <Skeleton className="h-56 w-full rounded-3xl" />
      </div>
    );
  }

  if (entries.length === 0) return null;

  const safeIndex = Math.min(Math.max(0, activeIndex), entries.length - 1);
  const activeEntry = entries[safeIndex];
  const total = entries.length;
  const progressPct = total > 1 ? Math.round(((safeIndex + 1) / total) * 100) : 100;

  const activeDate = getDateLabel(activeEntry);
  const activeCategory = getCategoryMeta(activeEntry.category);
  const activeImage = assetUrl(activeEntry.image_url);

  const goPrev = () => setActiveIndex((idx) => Math.max(0, idx - 1));
  const goNext = () => setActiveIndex((idx) => Math.min(total - 1, idx + 1));

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-xs font-semibold tracking-wider text-ink-500 uppercase tabular-nums sm:text-xs">
          {mode === 'interactive'
            ? `Chapter ${formatChapterNumber(safeIndex)} of ${String(total).padStart(2, '0')}`
            : `${total} Milestone${total === 1 ? '' : 's'}`}
        </p>

        <div
          role="tablist"
          aria-label="Milestones view mode"
          className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'interactive'}
            onClick={() => setMode('interactive')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
              mode === 'interactive'
                ? 'bg-brand-green-dark text-white shadow-xs'
                : 'text-ink-600 hover:text-brand-black',
            )}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden />
            Interactive
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'all'}
            onClick={() => setMode('all')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors',
              mode === 'all'
                ? 'bg-brand-green-dark text-white shadow-xs'
                : 'text-ink-600 hover:text-brand-black',
            )}
          >
            <LayoutList className="size-3.5" aria-hidden />
            View All
          </button>
        </div>
      </div>

      {mode === 'interactive' ? (
        <div
          tabIndex={0}
          onKeyDown={handleKeyDown}
          aria-label="Interactive milestone chapters"
          className="space-y-4 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-green-dark sm:space-y-5"
        >
          {/* Horizontal Chapter Scrubber Rail */}
          <div className="space-y-2">
            <ScrollStrip fadeFrom="white" contentClassName="gap-2 pb-1">
              {entries.map((entry, idx) => {
                const isActive = idx === safeIndex;
                const isPast = idx < safeIndex;
                const label = getDateLabel(entry);
                return (
                  <button
                    key={entry.id}
                    ref={(el) => {
                      pillRefs.current[idx] = el;
                    }}
                    type="button"
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => setActiveIndex(idx)}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap transition-all',
                      isActive
                        ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-soft'
                        : isPast
                          ? 'border-brand-green/30 bg-leaf-50 text-brand-green-dark hover:border-brand-green/60'
                          : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:bg-ink-50',
                    )}
                  >
                    <span
                      className={cn(
                        'font-mono text-[10px] tabular-nums',
                        isActive ? 'text-emerald-200' : 'text-ink-400',
                      )}
                    >
                      {formatChapterNumber(idx)}
                    </span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </ScrollStrip>

            <div className="h-1 w-full overflow-hidden rounded-full bg-ink-100" aria-hidden>
              <div
                className="h-full rounded-full bg-linear-to-r from-brand-green-dark to-brand-green transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Focused Spotlight Card */}
          <div
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            className="touch-pan-y overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.article
                key={activeEntry.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={cn(
                  activeImage
                    ? 'grid md:grid-cols-12'
                    : 'relative grid md:grid-cols-12',
                )}
              >
                {activeImage ? (
                  <div className="md:col-span-5">
                    <SmartImage
                      src={activeImage}
                      alt={activeEntry.title}
                      label={activeDate}
                      className="aspect-16/10 h-full w-full md:aspect-auto md:min-h-64"
                    />
                  </div>
                ) : (
                  <div
                    aria-hidden
                    className="hidden flex-col justify-between border-r border-ink-100 bg-linear-to-br from-leaf-50 via-white to-ink-50 p-7 md:col-span-4 md:flex"
                  >
                    <span className="font-mono text-xs font-semibold tracking-[0.2em] text-brand-green-dark uppercase">
                      Chapter {formatChapterNumber(safeIndex)}
                    </span>
                    <div>
                      <p className="font-display text-5xl font-bold leading-none text-brand-green-dark/20 tabular-nums lg:text-6xl">
                        {activeEntry.year}
                      </p>
                      <p className="mt-2 text-xs font-medium text-ink-500">{activeDate}</p>
                    </div>
                  </div>
                )}

                <div
                  className={cn(
                    'flex flex-col justify-center p-4 sm:p-7 lg:p-9',
                    activeImage ? 'md:col-span-7' : 'md:col-span-8',
                  )}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="green" className="tabular-nums">
                      {activeDate}
                    </Badge>
                    {activeCategory && (
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
                          activeCategory.badgeClass,
                        )}
                      >
                        {activeCategory.label}
                      </span>
                    )}
                    {activeEntry.highlight && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700 ring-1 ring-inset ring-ink-200">
                        <Sparkles className="size-3 text-brand-green-dark" aria-hidden />
                        {activeEntry.highlight}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 font-display text-xl font-bold leading-snug text-brand-black sm:text-3xl">
                    {activeEntry.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-600 sm:text-base">
                    {activeEntry.description}
                  </p>
                </div>
              </motion.article>
            </AnimatePresence>

            {/* Footer Controls */}
            <div className="flex items-center justify-between gap-2 border-t border-ink-100 bg-ink-50/55 px-3.5 py-2.5 sm:px-6 sm:py-3">
              <button
                type="button"
                onClick={goPrev}
                disabled={safeIndex === 0}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-brand-black transition-colors hover:bg-leaf-50 hover:text-brand-green-dark disabled:cursor-not-allowed disabled:opacity-40 sm:px-3.5"
              >
                <ArrowLeft className="size-3.5" aria-hidden />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1.5" aria-label="Milestone pagination">
                {total <= 12 ? (
                  entries.map((entry, idx) => (
                    <button
                      key={entry.id}
                      type="button"
                      aria-label={`Go to ${entry.title}`}
                      aria-current={idx === safeIndex}
                      onClick={() => setActiveIndex(idx)}
                      className={cn(
                        'h-2 rounded-full transition-all',
                        idx === safeIndex ? 'w-5 bg-brand-green-dark' : 'w-2 bg-ink-300 hover:bg-ink-400',
                      )}
                    />
                  ))
                ) : (
                  <span className="text-xs font-semibold text-ink-600 tabular-nums">
                    {safeIndex + 1} / {total}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={goNext}
                disabled={safeIndex === total - 1}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-brand-green-dark px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-green disabled:cursor-not-allowed disabled:opacity-40 sm:px-3.5"
              >
                <span>Next</span>
                <ArrowRight className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Compact View All Mode */
        <ol className="relative space-y-3 border-l-2 border-brand-green/25 pl-4 sm:space-y-4 sm:pl-8">
          {entries.map((entry, idx) => {
            const dateBadge = getDateLabel(entry);
            const categoryMeta = getCategoryMeta(entry.category);
            const img = assetUrl(entry.image_url);
            return (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-5 -left-[25px] flex size-4 items-center justify-center rounded-full border-2 border-white shadow-xs sm:-left-[41px] sm:size-4.5',
                    idx === safeIndex ? 'bg-brand-green-dark ring-4 ring-leaf-100' : 'bg-brand-green/75',
                  )}
                />
                <button
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setMode('interactive');
                  }}
                  className={cn(
                    'group w-full overflow-hidden rounded-2xl border border-ink-100 bg-white text-left shadow-soft transition-all hover:border-brand-green/35 hover:shadow-lift',
                    img && 'grid md:grid-cols-12',
                  )}
                >
                  {img && (
                    <div className="md:col-span-4 lg:col-span-3">
                      <SmartImage
                        src={img}
                        alt={entry.title}
                        label={dateBadge}
                        className="aspect-16/10 h-full w-full md:aspect-auto"
                      />
                    </div>
                  )}
                  <div className={cn('p-4 sm:p-5', img && 'md:col-span-8 lg:col-span-9')}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="green" className="tabular-nums">
                        {dateBadge}
                      </Badge>
                      {categoryMeta && (
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                            categoryMeta.badgeClass,
                          )}
                        >
                          {categoryMeta.label}
                        </span>
                      )}
                      {entry.highlight && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-[10px] font-semibold text-ink-600">
                          {entry.highlight}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 font-display text-base font-bold text-brand-black group-hover:text-brand-green-dark sm:text-xl">
                      {entry.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-600 sm:text-sm">
                      {entry.description}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
