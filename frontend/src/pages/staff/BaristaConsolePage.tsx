import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellOff, Check, Coffee, Leaf, Minus, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import {
  useBaristaBeans,
  useBaristaDashboard,
  useBaristaQueue,
  useUpdateBaristaOrderStatus,
  useUpdateBeanStock,
} from '@/lib/staffQueries';
import { cn, elapsedMinutes, formatPrice, playChime } from '@/lib/utils';
import { errorMessage } from '@/lib/api';
import type { Order, OrderStatus } from '@/types/api';

function TicketCard({
  order,
  nowMs,
  busy,
  onTransition,
}: {
  order: Order;
  nowMs: number;
  busy: boolean;
  onTransition: (id: number, status: OrderStatus) => void;
}) {
  const mins = elapsedMinutes(order.created_at, nowMs);
  const ageColor = mins > 15 ? 'bg-red-500/20 text-red-300' : mins > 8 ? 'bg-amber-500/20 text-amber-300' : 'bg-brand-green/20 text-brand-green';

  return (
    <article className="flex flex-col rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-lg font-bold text-white">{order.order_number}</p>
          <p className="text-xs text-white/60 capitalize">
            {order.order_type} · {order.payment_method}
          </p>
        </div>
        <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', ageColor)}>
          {mins}m
        </span>
      </div>

      <ul className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-sm">
        {(order.order_items ?? []).map((item) => (
          <li key={item.id} className="text-white/90">
            <span className="font-bold text-brand-green">{item.quantity}×</span>{' '}
            {item.product?.name ?? `Item #${item.product_id}`}
            {item.special_instructions && (
              <p className="ml-5 text-xs text-amber-300">Note: {item.special_instructions}</p>
            )}
          </li>
        ))}
      </ul>

      {order.notes && (
        <p className="mt-2 rounded-xl bg-white/5 px-3 py-1.5 text-xs text-white/75">{order.notes}</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2 pt-1">
        {(order.status === 'pending' || order.status === 'confirmed') && (
          <Button
            size="sm"
            loading={busy}
            className="flex-1"
            onClick={() => onTransition(order.id, 'preparing')}
          >
            <Coffee className="size-3.5" aria-hidden /> Start Brewing
          </Button>
        )}
        {order.status === 'preparing' && (
          <Button
            size="sm"
            loading={busy}
            className="flex-1"
            onClick={() => onTransition(order.id, 'ready')}
          >
            <Sparkles className="size-3.5" aria-hidden /> Mark Ready
          </Button>
        )}
        {order.status === 'ready' && (
          <Button
            size="sm"
            variant="light"
            loading={busy}
            className="flex-1"
            onClick={() => onTransition(order.id, 'completed')}
          >
            <Check className="size-3.5" aria-hidden /> Complete
          </Button>
        )}
      </div>
    </article>
  );
}

export default function BaristaConsolePage() {
  const { data: stats } = useBaristaDashboard();
  const { data: queue, isLoading, refetch, isFetching } = useBaristaQueue();
  const updateStatus = useUpdateBaristaOrderStatus();
  const { data: beans = [] } = useBaristaBeans();
  const updateBeanStock = useUpdateBeanStock();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showBeans, setShowBeans] = useState(false);
  const [mobileCol, setMobileCol] = useState<'new' | 'preparing' | 'ready'>('new');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);
  const prevPendingRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const newOrders = useMemo(
    () => [...(queue?.pending_orders ?? []), ...(queue?.confirmed_orders ?? [])],
    [queue],
  );
  const preparingOrders = queue?.preparing_orders ?? [];
  const readyOrders = queue?.ready_orders ?? [];

  useEffect(() => {
    const count = newOrders.length;
    if (prevPendingRef.current !== null && count > prevPendingRef.current && soundEnabled) {
      playChime();
    }
    prevPendingRef.current = count;
  }, [newOrders.length, soundEnabled]);

  const handleTransition = async (id: number, status: OrderStatus) => {
    setActionError(null);
    try {
      await updateStatus.mutateAsync({ id, status });
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <div className="container-page space-y-4 py-4 sm:space-y-6 sm:py-6">
      <Seo title="Barista Console" path="/staff/barista" />

      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <h1 className="font-display text-xl font-bold text-white sm:text-2xl lg:text-3xl">Barista Console</h1>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10 sm:px-4"
          >
            {soundEnabled ? <Bell className="size-3.5 text-brand-green" /> : <BellOff className="size-3.5 text-white/50" />}
            <span>{soundEnabled ? 'Alerts' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBeans((v) => !v)}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors sm:px-4',
              showBeans ? 'border-brand-green bg-brand-green-dark text-white' : 'border-white/15 bg-white/5 text-white hover:bg-white/10',
            )}
          >
            <Leaf className="size-3.5" aria-hidden />
            <span className="sm:hidden">Beans ({beans.length})</span>
            <span className="hidden sm:inline">Bean Stock ({beans.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh queue"
            className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10 sm:w-auto sm:px-4"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {[
          ['Pending', stats?.pending_orders ?? newOrders.length],
          ['Preparing', stats?.preparing_orders ?? preparingOrders.length],
          ['Completed Today', stats?.completed_today ?? 0],
          ['Revenue Today', formatPrice(stats?.total_revenue_today ?? 0)],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-white/10 bg-white/5 p-2.5 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 sm:text-xs">{label}</p>
            <p className="mt-0.5 font-display text-lg font-bold text-white sm:mt-1 sm:text-2xl">{val}</p>
          </div>
        ))}
      </div>

      {actionError && (
        <div role="alert" className="rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-200">{actionError}</div>
      )}

      {showBeans && (
        <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-display text-xl font-bold">Coffee Bean Stock</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {beans.map((b) => {
              const qty = b.stock_quantity ?? 0;
              return (
                <div key={b.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-brand-black p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{b.name}</p>
                    <p className="text-xs text-white/55">{b.origin_country}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={qty <= 0 || updateBeanStock.isPending}
                      onClick={() => updateBeanStock.mutate({ id: b.id, stock_quantity: Math.max(0, qty - 1) })}
                      className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40"
                      aria-label={`Decrease ${b.name} stock`}
                    >
                      <Minus className="size-3.5" />
                    </button>
                    <span className={cn('min-w-8 text-center text-sm font-bold', qty < 10 ? 'text-amber-300' : 'text-white')}>
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={updateBeanStock.isPending}
                      onClick={() => updateBeanStock.mutate({ id: b.id, stock_quantity: qty + 1 })}
                      className="flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                      aria-label={`Increase ${b.name} stock`}
                    >
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile column switcher */}
      <div className="grid grid-cols-3 gap-2 lg:hidden">
        {[
          ['new', `New (${newOrders.length})`],
          ['preparing', `Preparing (${preparingOrders.length})`],
          ['ready', `Ready (${readyOrders.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMobileCol(k as 'new' | 'preparing' | 'ready')}
            className={cn(
              'h-11 rounded-full text-xs font-semibold',
              mobileCol === k ? 'bg-brand-green-dark text-white' : 'bg-white/10 text-white/70',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-3xl bg-white/10" />
          <Skeleton className="h-72 rounded-3xl bg-white/10" />
          <Skeleton className="h-72 rounded-3xl bg-white/10" />
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {[
            { key: 'new', title: 'New & Confirmed', items: newOrders, tone: 'light' as const },
            { key: 'preparing', title: 'Preparing', items: preparingOrders, tone: 'light' as const },
            { key: 'ready', title: 'Ready for Pickup / Delivery', items: readyOrders, tone: 'green' as const },
          ].map((col) => (
            <section
              key={col.key}
              className={cn(
                'flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-4',
                mobileCol !== col.key && 'hidden lg:flex',
              )}
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-xl font-bold">{col.title}</h2>
                <Badge tone={col.tone}>{col.items.length}</Badge>
              </div>
              {col.items.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-white/45">
                  No orders in this column
                </p>
              ) : (
                col.items.map((order) => (
                  <TicketCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    busy={updateStatus.isPending}
                    onTransition={handleTransition}
                  />
                ))
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
