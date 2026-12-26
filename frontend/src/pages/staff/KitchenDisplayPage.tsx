import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, BellOff, Check, ChefHat, Flame, Maximize2, Minimize2, RefreshCw, Sparkles } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useKitchenDashboard, useKitchenQueue, useUpdateKitchenOrderStatus } from '@/lib/staffQueries';
import { cn, elapsedMinutes, playChime } from '@/lib/utils';
import { errorMessage } from '@/lib/api';
import type { Order, OrderStatus } from '@/types/api';

function nextKitchenAction(status: OrderStatus): { next: OrderStatus; label: string; Icon: typeof Flame } | null {
  if (status === 'pending' || status === 'confirmed') {
    return { next: 'preparing', label: 'Start Prep', Icon: Flame };
  }
  if (status === 'preparing') {
    return { next: 'ready', label: 'Bump Ready', Icon: Sparkles };
  }
  if (status === 'ready') {
    return { next: 'completed', label: 'Complete', Icon: Check };
  }
  return null;
}

export default function KitchenDisplayPage() {
  const { data: stats } = useKitchenDashboard();
  const { data: queue, isLoading, refetch, isFetching } = useKitchenQueue();
  const updateStatus = useUpdateKitchenOrderStatus();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevTotalRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const allTickets = useMemo(() => {
    if (!queue) return [];
    return [
      ...(queue.pending_orders ?? []),
      ...(queue.confirmed_orders ?? []),
      ...(queue.preparing_orders ?? []),
      ...(queue.ready_orders ?? []),
    ];
  }, [queue]);

  useEffect(() => {
    const incoming = (queue?.pending_orders?.length ?? 0) + (queue?.confirmed_orders?.length ?? 0);
    if (prevTotalRef.current !== null && incoming > prevTotalRef.current && soundEnabled) {
      playChime();
    }
    prevTotalRef.current = incoming;
  }, [queue, soundEnabled]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // Ignore fullscreen permissions failure
    }
  };

  const handleBump = async (order: Order, nextStatus: OrderStatus) => {
    setError(null);
    try {
      await updateStatus.mutateAsync({ id: order.id, status: nextStatus });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="container-page space-y-4 py-4 sm:space-y-6 sm:py-6">
      <Seo title="Kitchen Display System (KDS)" path="/staff/kitchen" />

      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="hidden size-10 items-center justify-center rounded-2xl bg-brand-green-dark text-white sm:flex">
            <ChefHat className="size-5" aria-hidden />
          </span>
          <h1 className="font-display text-xl font-bold text-white sm:text-2xl lg:text-3xl">Food Ticket Rail</h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10 sm:px-4"
          >
            {soundEnabled ? <Bell className="size-3.5 text-brand-green" /> : <BellOff className="size-3.5 text-white/50" />}
            {soundEnabled ? 'Alerts' : 'Muted'}
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="hidden h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10 md:inline-flex"
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh tickets"
            className="inline-flex size-9 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10 sm:w-auto sm:px-4"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {[
          ['Pending Food', stats?.pending_orders ?? 0],
          ['Preparing', stats?.preparing_orders ?? 0],
          ['Completed Today', stats?.completed_today ?? 0],
          ['Active Rail', allTickets.length],
        ].map(([label, val]) => (
          <div key={String(label)} className="rounded-2xl border border-white/10 bg-white/5 p-2.5 sm:p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 sm:text-xs">{label}</p>
            <p className="mt-0.5 font-display text-lg font-bold text-white sm:mt-1 sm:text-2xl">{val}</p>
          </div>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-200">{error}</div>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl bg-white/10" />)}
        </div>
      ) : allTickets.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/15 py-20 text-center">
          <ChefHat className="mx-auto size-10 text-brand-green" aria-hidden />
          <p className="mt-3 font-display text-2xl font-bold text-white">Kitchen rail is clear</p>
          <p className="mt-1 text-sm text-white/60">New food tickets will appear here automatically every 10 seconds.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {allTickets.map((order) => {
            const mins = elapsedMinutes(order.created_at, nowMs);
            const headerBg = mins > 20 ? 'bg-red-600' : mins >= 10 ? 'bg-amber-600' : 'bg-brand-green-dark';
            const action = nextKitchenAction(order.status);

            return (
              <article key={order.id} className="flex flex-col overflow-hidden rounded-3xl border border-white/15 bg-white/5">
                <header className={cn('flex items-center justify-between px-4 py-3 text-white', headerBg)}>
                  <div>
                    <p className="font-display text-lg font-bold">{order.order_number}</p>
                    <p className="text-xs uppercase tracking-wider text-white/80">
                      {order.order_type} · {order.status}
                    </p>
                  </div>
                  <span className="rounded-full bg-black/30 px-3 py-1 font-mono text-sm font-bold">
                    {mins}m
                  </span>
                </header>

                <ul className="flex-1 space-y-2 p-4 text-sm">
                  {(order.order_items ?? []).map((item) => (
                    <li key={item.id} className="border-b border-white/5 pb-2 last:border-0">
                      <div className="flex items-start gap-2">
                        <Badge tone="light" className="px-2 py-0.5 font-mono">{item.quantity}×</Badge>
                        <span className="font-semibold text-white">{item.product?.name ?? `Item #${item.product_id}`}</span>
                      </div>
                      {item.special_instructions && (
                        <p className="mt-1 ml-9 text-xs text-amber-300">Note: {item.special_instructions}</p>
                      )}
                    </li>
                  ))}
                </ul>

                {order.notes && (
                  <p className="mx-4 mb-3 rounded-xl bg-white/5 px-3 py-2 text-xs text-white/75">{order.notes}</p>
                )}

                {action && (
                  <div className="border-t border-white/10 p-3">
                    <Button
                      size="lg"
                      loading={updateStatus.isPending}
                      onClick={() => void handleBump(order, action.next)}
                      className="w-full"
                    >
                      <action.Icon className="size-4" aria-hidden /> {action.label}
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
