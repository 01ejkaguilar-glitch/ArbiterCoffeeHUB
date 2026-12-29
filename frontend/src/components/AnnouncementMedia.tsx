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
  onImageClick,
  className,
}: {
  images: string[];
  layout?: AnnouncementLayout | null;
  alt: string;
  compact?: boolean;
  onImageClick?: (index: number) => void;
  className?: string;
}) {
  const valid = images.filter(Boolean);
  if (valid.length === 0) return null;

  const activeLayout: AnnouncementLayout = layout ?? 'classic';

  if (valid.length === 1) {
    return (
      <div className={cn('overflow-hidden bg-ink-100', className)}>
        <MediaTile
          src={valid[0]}
          alt={alt}
          index={0}
          onImageClick={onImageClick}
          className={compact ? 'aspect-[16/10]' : 'aspect-[16/10] max-h-[420px] sm:aspect-[16/9]'}
        />
      </div>
    );
  }

  const count = valid.length;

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
                  ? 'aspect-[4/4]'
                  : 'aspect-[4/5] max-h-[380px]'
                : compact
                  ? 'aspect-[3/4]'
                  : 'aspect-[3/4] max-h-[340px]'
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
            className={compact ? 'aspect-[21/9]' : 'aspect-[21/9] max-h-[240px]'}
          />
          <MediaTile
            src={valid[1]}
            alt={alt}
            index={1}
            onImageClick={onImageClick}
            className={compact ? 'aspect-[16/9]' : 'aspect-[16/9] max-h-[260px]'}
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
          className={compact ? 'aspect-[21/9]' : 'aspect-[21/9] max-h-[240px]'}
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
              className={compact ? 'aspect-[4/3]' : 'aspect-[4/3] max-h-[190px]'}
            />
          ))}
        </div>
      </div>
    );
  }

  // Frame: large left feature + vertical stack on the right
  if (activeLayout === 'frame') {
    const side = valid.slice(1, 4);
    const overflow = count - (1 + side.length);
    return (
      <div
        className={cn(
          'grid grid-cols-3 gap-0.5 overflow-hidden bg-white',
          compact ? 'h-48 sm:h-56' : 'h-64 sm:h-80',
          className,
        )}
      >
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
            <div key={`${src}-${idx + 1}`} className="min-h-0">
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
              compact ? 'aspect-[4/3]' : 'aspect-[4/3] max-h-[240px]',
              visible.length === 3 && i === 0 && 'col-span-2 aspect-[16/9]',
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
            className={compact ? 'aspect-[4/3]' : 'aspect-[4/3] max-h-[300px]'}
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
            className={compact ? 'aspect-[16/9]' : 'aspect-[16/9] max-h-[280px]'}
          />
        </div>
        {valid.slice(1, 3).map((src, idx) => (
          <MediaTile
            key={`${src}-${idx + 1}`}
            src={src}
            alt={alt}
            index={idx + 1}
            onImageClick={onImageClick}
            className={compact ? 'aspect-[4/3]' : 'aspect-[4/3] max-h-[220px]'}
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
          className={compact ? 'aspect-[16/9]' : 'aspect-[16/9] max-h-[280px]'}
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
          className={compact ? 'aspect-square' : 'aspect-square max-h-[190px]'}
        />
      ))}
    </div>
  );
}
