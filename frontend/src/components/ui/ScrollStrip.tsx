import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type FadeSurface = 'white' | 'ink-50' | 'dark' | 'green';

const FADE_LEFT: Record<FadeSurface, string> = {
  white: 'from-white via-white/85 to-transparent',
  'ink-50': 'from-ink-50 via-ink-50/85 to-transparent',
  dark: 'from-brand-black via-brand-black/85 to-transparent',
  green: 'from-brand-green-dark via-brand-green-dark/85 to-transparent',
};

const FADE_RIGHT: Record<FadeSurface, string> = {
  white: 'from-white via-white/85 to-transparent',
  'ink-50': 'from-ink-50 via-ink-50/85 to-transparent',
  dark: 'from-brand-black via-brand-black/85 to-transparent',
  green: 'from-brand-green-dark via-brand-green-dark/85 to-transparent',
};

const CHEVRON_BTN: Record<FadeSurface, string> = {
  white: 'border-ink-200 bg-white/95 text-ink-700 shadow-xs hover:bg-ink-50',
  'ink-50': 'border-ink-200 bg-white/95 text-ink-700 shadow-xs hover:bg-ink-50',
  dark: 'border-white/20 bg-brand-black/90 text-white shadow-xs hover:bg-white/15',
  green: 'border-white/25 bg-brand-green-dark/90 text-white shadow-xs hover:bg-white/15',
};

export interface ScrollStripProps {
  children: ReactNode;
  as?: 'div' | 'nav';
  className?: string;
  contentClassName?: string;
  fadeFrom?: FadeSurface;
  role?: string;
  'aria-label'?: string;
}

export function ScrollStrip({
  children,
  as = 'div',
  className,
  contentClassName,
  fadeFrom = 'white',
  role,
  'aria-label': ariaLabel,
}: ScrollStripProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState({ canLeft: false, canRight: false });

  const updateEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const canLeft = el.scrollLeft > 2;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdges((prev) =>
      prev.canLeft === canLeft && prev.canRight === canRight ? prev : { canLeft, canRight },
    );
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    updateEdges();

    el.addEventListener('scroll', updateEdges, { passive: true });
    window.addEventListener('resize', updateEdges);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateEdges);
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', updateEdges);
      window.removeEventListener('resize', updateEdges);
      ro?.disconnect();
    };
  }, [updateEdges, children]);

  const scrollByDir = (dir: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(140, Math.round(el.clientWidth * 0.65));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  const Tag = as;

  return (
    <div className={cn('relative min-w-0', className)}>
      {edges.canLeft && (
        <>
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r',
              FADE_LEFT[fadeFrom],
            )}
          />
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label="Scroll left"
            className={cn(
              'absolute top-1/2 left-0.5 z-20 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border backdrop-blur-xs transition-opacity',
              CHEVRON_BTN[fadeFrom],
            )}
          >
            <ChevronLeft className="size-3.5" aria-hidden />
          </button>
        </>
      )}

      <Tag
        ref={scrollRef as never}
        role={role}
        aria-label={ariaLabel}
        className={cn(
          'no-scrollbar flex items-center gap-1.5 overflow-x-auto',
          edges.canLeft && 'pl-1',
          edges.canRight && 'pr-7',
          contentClassName,
        )}
      >
        {children}
      </Tag>

      {edges.canRight && (
        <>
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l',
              FADE_RIGHT[fadeFrom],
            )}
          />
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label="Scroll right"
            className={cn(
              'absolute top-1/2 right-0.5 z-20 flex size-6 -translate-y-1/2 items-center justify-center rounded-full border backdrop-blur-xs transition-opacity',
              CHEVRON_BTN[fadeFrom],
            )}
          >
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}
