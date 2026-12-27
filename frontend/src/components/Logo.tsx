import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function Logo({ variant = 'color', className, showText = true }: { variant?: 'color' | 'white'; className?: string; showText?: boolean }) {
  return (
    <Link to="/" className={cn('group inline-flex items-center gap-2.5', className)} aria-label="Arbiter Coffee Shop — home">
      <img
        src={variant === 'white' ? '/icons/mark-white.png' : '/icons/mark-color.png'}
        alt=""
        width={28}
        height={36}
        className="h-9 w-auto shrink-0 object-contain transition-transform duration-300 group-hover:-rotate-6"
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
