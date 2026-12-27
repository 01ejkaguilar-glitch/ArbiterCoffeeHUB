import { useEffect, useState } from 'react';
import { getOpenStatus } from '@/lib/hours';
import { useOperatingHours } from '@/lib/queries';
import { DEFAULT_HOURS } from '@/config/brand';
import { cn } from '@/lib/utils';

/** Live open/closed status in Asia/Manila time; re-evaluates every minute. */
export function useOpenStatus() {
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  return getOpenStatus(hours, now);
}

export function OpenStatusBadge({ variant = 'light', showDetail = true, className }: { variant?: 'light' | 'dark' | 'glass'; showDetail?: boolean; className?: string }) {
  const status = useOpenStatus();
  const styles = {
    light: 'bg-leaf-50 text-brand-black ring-ink-100',
    dark: 'bg-brand-black text-white ring-white/10',
    glass: 'bg-white/10 text-white ring-white/20 backdrop-blur-md',
  } as const;

  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset', styles[variant], className)}
      aria-live="polite"
    >
      <span className="relative flex size-2">
        {status.isOpen && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-green opacity-75" />}
        <span className={cn('relative inline-flex size-2 rounded-full', status.isOpen ? 'bg-brand-green' : 'bg-red-500')} />
      </span>
      <span className="font-semibold">{status.label}</span>
      {showDetail && <span className="opacity-70">· {status.detail}</span>}
    </span>
  );
}
