import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Dark-green hero band used at the top of inner pages (sits under the fixed header). */
export function PageHero({ eyebrow, title, description, children, className }: { eyebrow?: string; title: string; description?: string; children?: ReactNode; className?: string }) {
  return (
    <section className={cn('relative overflow-hidden bg-brand-green-dark pt-28 pb-14 text-white sm:pt-36 sm:pb-20', className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-green/40 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full bg-brand-black/30 blur-3xl" />
        <img src="/icons/watermark-white.png" alt="" className="absolute -right-8 -bottom-16 w-64 rotate-12 object-contain opacity-[0.09] sm:w-80" />
      </div>
      <div className="container-page relative animate-fade-up">
        {eyebrow && <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-white/70">{eyebrow}</p>}
        <h1 className="max-w-3xl text-4xl font-bold sm:text-5xl lg:text-6xl">{title}</h1>
        {description && <p className="mt-5 max-w-2xl text-lg text-white/75">{description}</p>}
        {children}
      </div>
    </section>
  );
}
