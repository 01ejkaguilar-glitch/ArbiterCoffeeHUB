import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function Logo({ variant = 'color', className, showText = true }: { variant?: 'color' | 'white'; className?: string; showText?: boolean }) {
  return (
    <Link to="/" className={cn('group inline-flex items-center gap-2.5', className)} aria-label="Arbiter Coffee Shop — home">
      <img
        src="/icons/logo96.png"
        alt=""
        width={36}
        height={36}
        className={cn('size-9 transition-transform duration-300 group-hover:-rotate-6', variant === 'white' && 'brightness-0 invert')}
      />
      {showText && (
        <span className="flex flex-col leading-none">
          <span className={cn('whitespace-nowrap font-display text-lg font-bold', variant === 'white' ? 'text-white' : 'text-brand-black')}>Arbiter Coffee</span>
          <span className={cn('text-[10px] font-semibold uppercase tracking-[0.28em]', variant === 'white' ? 'text-white/70' : 'text-brand-green-dark')}>
            SHOP
          </span>
        </span>
      )}
    </Link>
  );
}
