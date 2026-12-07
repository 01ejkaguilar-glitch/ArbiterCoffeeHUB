import { CheckCircle2, Clock, Coffee, PackageCheck, Sparkles, XCircle } from 'lucide-react';
import type { OrderStatus } from '@/types/api';
import { cn } from '@/lib/utils';

const STATUS_META: Record<OrderStatus, { label: string; badgeClass: string }> = {
  pending: { label: 'Pending', badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200' },
  confirmed: { label: 'Confirmed', badgeClass: 'bg-sky-50 text-sky-800 ring-sky-200' },
  preparing: { label: 'Preparing', badgeClass: 'bg-amber-100 text-amber-900 ring-amber-300' },
  ready: { label: 'Ready', badgeClass: 'bg-leaf-100 text-brand-green-dark ring-brand-green/30' },
  completed: { label: 'Completed', badgeClass: 'bg-brand-green-dark text-white ring-brand-green-dark' },
  cancellation_requested: { label: 'Cancellation Requested', badgeClass: 'bg-orange-50 text-orange-800 ring-orange-200' },
  cancelled: { label: 'Cancelled', badgeClass: 'bg-red-50 text-red-700 ring-red-200' },
};

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const meta = STATUS_META[status] ?? { label: status, badgeClass: 'bg-ink-100 text-ink-700 ring-ink-200' };
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset', meta.badgeClass, className)}>
      {meta.label}
    </span>
  );
}

const STEPS: Array<{ key: OrderStatus; label: string; Icon: typeof Clock }> = [
  { key: 'pending', label: 'Received', Icon: Clock },
  { key: 'confirmed', label: 'Confirmed', Icon: CheckCircle2 },
  { key: 'preparing', label: 'Brewing', Icon: Coffee },
  { key: 'ready', label: 'Ready', Icon: Sparkles },
  { key: 'completed', label: 'Completed', Icon: PackageCheck },
];

export function OrderStepper({ status }: { status: OrderStatus }) {
  if (status === 'cancelled' || status === 'cancellation_requested') {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800">
        <XCircle className="size-6 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">
            {status === 'cancelled' ? 'Order Cancelled' : 'Cancellation Requested'}
          </p>
          <p className="text-sm opacity-80">
            {status === 'cancelled'
              ? 'This order has been cancelled.'
              : 'Our team is reviewing your cancellation request.'}
          </p>
        </div>
      </div>
    );
  }

  const currentIdx = Math.max(0, STEPS.findIndex((s) => s.key === status));

  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Order progress">
      {STEPS.map(({ key, label, Icon }, idx) => {
        const done = idx <= currentIdx;
        const active = idx === currentIdx;
        return (
          <li key={key} className="flex flex-col items-center text-center">
            <div
              className={cn(
                'flex size-10 items-center justify-center rounded-full border-2 transition-colors sm:size-11',
                done
                  ? 'border-brand-green-dark bg-brand-green-dark text-white'
                  : 'border-ink-200 bg-white text-ink-300',
                active && 'ring-4 ring-brand-green/20',
              )}
            >
              <Icon className="size-4 sm:size-5" aria-hidden />
            </div>
            <span className={cn('mt-2 text-[11px] font-semibold sm:text-xs', done ? 'text-brand-black' : 'text-ink-500')}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
