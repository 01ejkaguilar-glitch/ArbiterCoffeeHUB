import { useId, useState, type ReactNode } from 'react';
import { Coffee, Leaf, Megaphone, Sandwich } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-ink-100', className)} aria-hidden />;
}

export function Badge({ children, tone = 'green', className }: { children: ReactNode; tone?: 'green' | 'dark' | 'light' | 'muted'; className?: string }) {
  const tones = {
    green: 'bg-leaf-50 text-brand-green-dark ring-brand-green/20',
    dark: 'bg-brand-black text-white ring-brand-black',
    light: 'bg-white/15 text-white ring-white/25 backdrop-blur',
    muted: 'bg-ink-100 text-ink-700 ring-ink-200',
  } as const;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset sm:gap-1.5 sm:px-3 sm:py-1 sm:text-xs', tones[tone], className)}>
      {children}
    </span>
  );
}

const PLACEHOLDER_ICONS = { coffee: Coffee, bean: Leaf, food: Sandwich, news: Megaphone } as const;

/**
 * Image with a branded placeholder. Real product photos aren't available yet,
 * so missing or broken images render a green gradient tile with an icon.
 */
export function SmartImage({
  src,
  alt,
  className,
  kind = 'coffee',
  label,
  naturalAspect = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  kind?: keyof typeof PLACEHOLDER_ICONS;
  label?: string;
  naturalAspect?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src && failedSrc === src);
  const patternId = useId();
  const Icon = PLACEHOLDER_ICONS[kind];

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          'relative flex items-center justify-center overflow-hidden bg-linear-to-br from-brand-green-dark via-[#005a2f] to-[#004d28] text-white',
          naturalAspect && 'aspect-square w-full',
          className,
        )}
      >
        <svg className="absolute inset-0 h-full w-full opacity-[0.08]" aria-hidden>
          <defs>
            <pattern id={patternId} width="18" height="18" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.5" fill="currentColor" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
        <div className="relative flex flex-col items-center gap-2 px-4 text-center">
          <Icon className="size-10 opacity-90" strokeWidth={1.5} aria-hidden />
          {label && <span className="font-display text-sm italic opacity-95">{label}</span>}
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailedSrc(src ?? null)}
      className={cn(naturalAspect ? 'block h-auto w-full object-contain' : 'object-cover', className)}
    />
  );
}

export function SectionHeading({ eyebrow, title, description, align = 'left', action }: { eyebrow?: string; title: string; description?: string; align?: 'left' | 'center'; action?: ReactNode }) {
  return (
    <div className={cn('mb-5 flex flex-col gap-2.5 sm:mb-12 sm:gap-4', align === 'center' ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between')}>
      <div className={cn('max-w-2xl', align === 'center' && 'mx-auto')}>
        {eyebrow && <p className="eyebrow mb-1.5 sm:mb-3">{eyebrow}</p>}
        <h2 className="text-2xl font-bold text-brand-black sm:text-4xl lg:text-5xl">{title}</h2>
        {description && <p className="mt-2 text-sm text-ink-500 sm:mt-4 sm:text-lg">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-ink-200 bg-ink-50 px-4 py-8 text-center sm:rounded-3xl sm:px-6 sm:py-14">
      {icon && <div className="mb-3 rounded-full bg-white p-3 text-brand-green-dark shadow-soft sm:mb-4 sm:p-4">{icon}</div>}
      <h3 className="font-display text-lg font-bold sm:text-xl">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-ink-500 sm:mt-2 sm:text-base">{description}</p>}
      {action && <div className="mt-4 sm:mt-6">{action}</div>}
    </div>
  );
}
