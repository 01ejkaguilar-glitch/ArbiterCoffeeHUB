import { Cake, Crown } from 'lucide-react';
import { cn } from '@/lib/utils';

export function VipBadge({
  label = 'VIP',
  passNumber,
  size = 'xs',
  tone = 'dark',
  className,
}: {
  label?: string;
  passNumber?: string | null;
  size?: 'xs' | 'sm';
  tone?: 'dark' | 'light';
  className?: string;
}) {
  return (
    <span
      title={passNumber ? `Arbiter Pass VIP · ${passNumber}` : 'Arbiter Pass VIP Member'}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border font-bold tracking-wide uppercase',
        size === 'xs' ? 'px-2 py-0.5 text-[10px] leading-none' : 'px-2.5 py-1 text-[11px] leading-none',
        tone === 'dark'
          ? 'border-[#d9b15e]/55 bg-[#141914] text-[#f3d88e]'
          : 'border-amber-300/90 bg-amber-50 text-amber-800',
        className,
      )}
    >
      <Crown className={size === 'xs' ? 'size-2.5 shrink-0' : 'size-3 shrink-0'} aria-hidden />
      <span>{label}</span>
      {passNumber && <span className="font-mono text-[9px] font-semibold opacity-85">{passNumber}</span>}
    </span>
  );
}

export function BirthMonthBadge({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span
      title="Customer is in their birth month — eligible for 1 complimentary birthday drink"
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-pink-300/60 bg-pink-500/15 font-semibold text-pink-200',
        compact ? 'px-2 py-0.5 text-[10px] leading-none' : 'px-2.5 py-1 text-[11px] leading-none',
        className,
      )}
    >
      <Cake className={compact ? 'size-2.5 shrink-0' : 'size-3 shrink-0'} aria-hidden />
      <span>{compact ? 'B-Day' : 'Birth Month · Free Drink'}</span>
    </span>
  );
}
