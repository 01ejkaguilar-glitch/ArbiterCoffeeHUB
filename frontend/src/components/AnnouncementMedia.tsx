import { cn } from '@/lib/utils';
import type { Announcement, AnnouncementLayout } from '@/types/api';

export const ANNOUNCEMENT_LAYOUTS: Array<{
  id: AnnouncementLayout;
  label: string;
  description: string;
}> = [
  { id: 'classic', label: 'Classic', description: 'Hero top with tiles below' },
  { id: 'columns', label: 'Columns', description: 'Tall side-by-side panels' },
  { id: 'banner', label: 'Banner', description: 'Wide banner with strip' },
  { id: 'frame', label: 'Frame', description: 'Large left feature & stack' },
  { id: 'grid', label: 'Grid', description: 'Balanced 2×2 gallery' },
];

export function getAnnouncementImages(
  item: Pick<Announcement, 'images' | 'featured_image'>,
): string[] {
  if (Array.isArray(item.images) && item.images.length > 0) {
    return item.images.filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
  }
  if (typeof item.featured_image === 'string' && item.featured_image.trim().length > 0) {
    return [item.featured_image.trim()];
  }
  return [];
}

interface MediaTileProps {
  src: string;
  alt: string;
  index: number;
  overflowCount?: number;
  className?: string;
  onImageClick?: (index: number) => void;
}

function MediaTile({ src, alt, index, overflowCount = 0, className, onImageClick }: MediaTileProps) {
  const inner = (
    <>
      <img
        src={src}
        alt={`${alt} — photo ${index + 1}`}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-300 group-hover/tile:scale-[1.03]"
      />
      {overflowCount > 0 && (
        <span className="absolute inset-0 flex items-center justify-center bg-brand-black/55 font-display text-xl font-bold text-white sm:text-2xl">
          +{overflowCount}
        </span>
      )}
    </>
  );

  if (onImageClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onImageClick(index);
        }}
        aria-label={`View photo ${index + 1} of ${alt}`}
        className={cn(
          'group/tile relative block h-full w-full cursor-pointer overflow-hidden bg-ink-100 focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-green-dark',
          className,
        )}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={cn('group/tile relative h-full w-full overflow-hidden bg-ink-100', className)}>
      {inner}
    </div>
  );
}

export function AnnouncementMedia({
  images,
  layout = 'classic',
  alt,
  compact = false,
  compactAspectClass = 'aspect-16/10',
  onImageClick,
  className,
}: {
  images: string[];
  layout?: AnnouncementLayout | null;
  alt: string;
  compact?: boolean;
  compactAspectClass?: string;
  onImageClick?: (index: number) => void;
  className?: string;
}) {
  const valid = images.filter(Boolean);
  if (valid.length === 0) return null;

  const activeLayout: AnnouncementLayout = layout ?? 'classic';
  const count = valid.length;

  // Compact mode: lock EVERY layout inside a uniform outer aspect frame for clean grids.
  if (compact) {
    if (count === 1) {
      return (
        <div className={cn('relative w-full overflow-hidden bg-ink-100', compactAspectClass, className)}>
          <div className="absolute inset-0">
            <MediaTile src={valid[0]} alt={alt} index={0} onImageClick={onImageClick} />
          </div>
        </div>
      );
    }

    if (activeLayout === 'columns') {
      const visible = valid.slice(0, 3);
      const overflow = count - visible.length;
      return (
        <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
          <div className={cn('absolute inset-0 grid gap-0.5', visible.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
            {visible.map((src, i) => (
              <div key={`${src}-${i}`} className="h-full min-h-0">
                <MediaTile
                  src={src}
                  alt={alt}
                  index={i}
                  overflowCount={i === visible.length - 1 ? overflow : 0}
                  onImageClick={onImageClick}
                />
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (activeLayout === 'banner') {
      if (count === 2) {
        return (
          <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
            <div className="absolute inset-0 grid grid-rows-2 gap-0.5">
              {valid.map((src, i) => (
                <div key={`${src}-${i}`} className="h-full min-h-0">
                  <MediaTile src={src} alt={alt} index={i} onImageClick={onImageClick} />
                </div>
              ))}
            </div>
          </div>
        );
      }
      const bottom = valid.slice(1, 4);
      const overflow = count - (1 + bottom.length);
      return (
        <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
          <div className="absolute inset-0 grid grid-rows-[55%_1fr] gap-0.5">
            <div className="h-full min-h-0">
              <MediaTile src={valid[0]} alt={alt} index={0} onImageClick={onImageClick} />
            </div>
            <div className={cn('grid h-full min-h-0 gap-0.5', bottom.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
              {bottom.map((src, idx) => (
                <div key={`${src}-${idx + 1}`} className="h-full min-h-0">
                  <MediaTile
                    src={src}
                    alt={alt}
                    index={idx + 1}
                    overflowCount={idx === bottom.length - 1 ? overflow : 0}
                    onImageClick={onImageClick}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeLayout === 'frame') {
      const side = valid.slice(1, 4);
      const overflow = count - (1 + side.length);
      return (
        <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
          <div className="absolute inset-0 grid grid-cols-3 gap-0.5">
            <div className="col-span-2 h-full min-h-0">
              <MediaTile src={valid[0]} alt={alt} index={0} onImageClick={onImageClick} />
            </div>
            <div
              className={cn(
                'grid h-full min-h-0 gap-0.5',
                side.length === 1 && 'grid-rows-1',
                side.length === 2 && 'grid-rows-2',
                side.length >= 3 && 'grid-rows-3',
              )}
            >
              {side.map((src, idx) => (
                <div key={`${src}-${idx + 1}`} className="h-full min-h-0">
                  <MediaTile
                    src={src}
                    alt={alt}
                    index={idx + 1}
                    overflowCount={idx === side.length - 1 ? overflow : 0}
                    onImageClick={onImageClick}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (activeLayout === 'grid') {
      const visible = valid.slice(0, 4);
      const overflow = count - visible.length;
      return (
        <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
          <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-0.5">
            {visible.map((src, i) => (
              <div
                key={`${src}-${i}`}
                className={cn('h-full min-h-0', visible.length === 3 && i === 0 && 'col-span-2')}
              >
                <MediaTile
                  src={src}
                  alt={alt}
                  index={i}
                  overflowCount={i === visible.length - 1 ? overflow : 0}
                  onImageClick={onImageClick}
                />
              </div>
            ))}
          </div>
        </div>
      );
    }

    // classic (default compact)
    if (count === 2) {
      return (
        <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
          <div className="absolute inset-0 grid grid-cols-2 gap-0.5">
            {valid.map((src, i) => (
              <div key={`${src}-${i}`} className="h-full min-h-0">
                <MediaTile src={src} alt={alt} index={i} onImageClick={onImageClick} />
              </div>
            ))}
          </div>
        </div>
      );
    }

    const bottom = valid.slice(1, 4);
    const overflow = count - (1 + bottom.length);
    return (
      <div className={cn('relative w-full overflow-hidden bg-white', compactAspectClass, className)}>
        <div className="absolute inset-0 grid grid-rows-[58%_1fr] gap-0.5">
          <div className="h-full min-h-0">
            <MediaTile src={valid[0]} alt={alt} index={0} onImageClick={onImageClick} />
          </div>
          <div className={cn('grid h-full min-h-0 gap-0.5', bottom.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
            {bottom.map((src, idx) => (
              <div key={`${src}-${idx + 1}`} className="h-full min-h-0">
                <MediaTile
                  src={src}
                  alt={alt}
                  index={idx + 1}
                  overflowCount={idx === bottom.length - 1 ? overflow : 0}
                  onImageClick={onImageClick}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (count === 1) {
    return (
      <div className={cn('overflow-hidden bg-ink-100', className)}>
        <MediaTile
          src={valid[0]}
          alt={alt}
          index={0}
          onImageClick={onImageClick}
          className="aspect-16/10 max-h-105 sm:aspect-video"
        />
      </div>
    );
  }

  // Columns: tall side-by-side panels (2 or 3 visible)
  if (activeLayout === 'columns') {
    const visible = valid.slice(0, 3);
    const overflow = count - visible.length;
    return (
      <div
        className={cn(
          'grid gap-0.5 overflow-hidden bg-white',
          visible.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
          className,
        )}
      >
        {visible.map((src, i) => (
          <MediaTile
            key={`${src}-${i}`}
            src={src}
            alt={alt}
            index={i}
            overflowCount={i === visible.length - 1 ? overflow : 0}
            onImageClick={onImageClick}
            className={
              visible.length === 2
                ? compact
                  ? 'aspect-4/4'
                  : 'aspect-4/5 max-h-95'
                : compact
                  ? 'aspect-3/4'
                  : 'aspect-3/4 max-h-85'
            }
          />
        ))}
      </div>
    );
  }

  // Banner: wide top hero + bottom row
  if (activeLayout === 'banner') {
    if (count === 2) {
      return (
        <div className={cn('grid gap-0.5 overflow-hidden bg-white', className)}>
          <MediaTile
            src={valid[0]}
            alt={alt}
            index={0}
            onImageClick={onImageClick}
            className={compact ? 'aspect-21/9' : 'aspect-21/9 max-h-60'}
          />
          <MediaTile
            src={valid[1]}
            alt={alt}
            index={1}
            onImageClick={onImageClick}
            className={compact ? 'aspect-video' : 'aspect-video max-h-65'}
          />
        </div>
      );
    }

    const bottom = valid.slice(1, 4);
    const overflow = count - (1 + bottom.length);
    return (
      <div className={cn('grid gap-0.5 overflow-hidden bg-white', className)}>
        <MediaTile
          src={valid[0]}
          alt={alt}
          index={0}
          onImageClick={onImageClick}
          className={compact ? 'aspect-21/9' : 'aspect-21/9 max-h-60'}
        />
        <div className={cn('grid gap-0.5', bottom.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
          {bottom.map((src, idx) => (
            <MediaTile
              key={`${src}-${idx + 1}`}
              src={src}
              alt={alt}
              index={idx + 1}
              overflowCount={idx === bottom.length - 1 ? overflow : 0}
              onImageClick={onImageClick}
              className={compact ? 'aspect-4/3' : 'aspect-4/3 max-h-47.5'}
            />
          ))}
        </div>
      </div>
    );
  }

  // Frame: large left feature + vertical stack on the right (strict 1:1 square)
  if (activeLayout === 'frame') {
    const side = valid.slice(1, 4);
    const overflow = count - (1 + side.length);
    return (
      <div className={cn('relative aspect-square w-full overflow-hidden bg-white', className)}>
        <div className="absolute inset-0 grid grid-cols-3 gap-0.5">
          <div className="col-span-2 h-full min-h-0">
            <MediaTile src={valid[0]} alt={alt} index={0} onImageClick={onImageClick} />
          </div>
          <div
            className={cn(
              'grid h-full min-h-0 gap-0.5',
              side.length === 1 && 'grid-rows-1',
              side.length === 2 && 'grid-rows-2',
              side.length >= 3 && 'grid-rows-3',
            )}
          >
            {side.map((src, idx) => (
              <div key={`${src}-${idx + 1}`} className="h-full min-h-0">
                <MediaTile
                  src={src}
                  alt={alt}
                  index={idx + 1}
                  overflowCount={idx === side.length - 1 ? overflow : 0}
                  onImageClick={onImageClick}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Grid: even 2×2 tiles (up to 4 visible)
  if (activeLayout === 'grid') {
    const visible = valid.slice(0, 4);
    const overflow = count - visible.length;
    return (
      <div className={cn('grid grid-cols-2 gap-0.5 overflow-hidden bg-white', className)}>
        {visible.map((src, i) => (
          <MediaTile
            key={`${src}-${i}`}
            src={src}
            alt={alt}
            index={i}
            overflowCount={i === visible.length - 1 ? overflow : 0}
            onImageClick={onImageClick}
            className={cn(
              compact ? 'aspect-4/3' : 'aspect-4/3 max-h-60',
              visible.length === 3 && i === 0 && 'col-span-2 aspect-video',
            )}
          />
        ))}
      </div>
    );
  }

  // Classic (default): Facebook-style top hero + row below
  if (count === 2) {
    return (
      <div className={cn('grid grid-cols-2 gap-0.5 overflow-hidden bg-white', className)}>
        {valid.map((src, i) => (
          <MediaTile
            key={`${src}-${i}`}
            src={src}
            alt={alt}
            index={i}
            onImageClick={onImageClick}
            className={compact ? 'aspect-4/3' : 'aspect-4/3 max-h-75'}
          />
        ))}
      </div>
    );
  }

  if (count === 3) {
    return (
      <div className={cn('grid grid-cols-2 gap-0.5 overflow-hidden bg-white', className)}>
        <div className="col-span-2">
          <MediaTile
            src={valid[0]}
            alt={alt}
            index={0}
            onImageClick={onImageClick}
            className={compact ? 'aspect-video' : 'aspect-video max-h-70'}
          />
        </div>
        {valid.slice(1, 3).map((src, idx) => (
          <MediaTile
            key={`${src}-${idx + 1}`}
            src={src}
            alt={alt}
            index={idx + 1}
            onImageClick={onImageClick}
            className={compact ? 'aspect-4/3' : 'aspect-4/3 max-h-55'}
          />
        ))}
      </div>
    );
  }

  const bottom = valid.slice(1, 4);
  const overflow = count - 4;
  return (
    <div className={cn('grid grid-cols-3 gap-0.5 overflow-hidden bg-white', className)}>
      <div className="col-span-3">
        <MediaTile
          src={valid[0]}
          alt={alt}
          index={0}
          onImageClick={onImageClick}
          className={compact ? 'aspect-video' : 'aspect-video max-h-70'}
        />
      </div>
      {bottom.map((src, idx) => (
        <MediaTile
          key={`${src}-${idx + 1}`}
          src={src}
          alt={alt}
          index={idx + 1}
          overflowCount={idx === bottom.length - 1 ? overflow : 0}
          onImageClick={onImageClick}
          className={compact ? 'aspect-square' : 'aspect-square max-h-47.5'}
        />
      ))}
    </div>
  );
}
