import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Dark-green hero band used at the top of inner pages (sits under the fixed header). */
export function PageHero({ eyebrow, title, description, children, className }: { eyebrow?: string; title: string; description?: string; children?: ReactNode; className?: string }) {
  return (
    <section className={cn('relative overflow-hidden bg-brand-green-dark pt-18 pb-7 text-white sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20', className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-green/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full bg-brand-black/30 blur-3xl" />
        <img src="/icons/watermark-white.png" alt="" className="absolute -right-8 -bottom-16 w-44 rotate-12 object-contain opacity-[0.09] sm:w-80" />
      </div>
      <div className="container-page relative animate-fade-up">
        {eyebrow && <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70 sm:mb-3 sm:text-xs">{eyebrow}</p>}
        <h1 className="max-w-3xl text-2xl font-bold leading-tight sm:text-5xl lg:text-6xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-white/75 sm:mt-5 sm:text-lg">{description}</p>}
        {children}
      </div>
    </section>
  );
}
