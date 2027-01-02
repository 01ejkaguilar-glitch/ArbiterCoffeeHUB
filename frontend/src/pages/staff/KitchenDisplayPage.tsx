import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Layers,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { StationDutyGate } from '@/components/staff/StationDutyGate';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { VipBadge } from '@/components/ui/VipBadge';
import { useKitchenDashboard, useKitchenQueue, useUpdateKitchenOrderStatus } from '@/lib/staffQueries';
import { extractComboDetails } from '@/lib/comboSet';
import { extractComplimentaryDetails, formatModifierChips } from '@/lib/productCustomizations';
import { cn, elapsedMinutes, playChime } from '@/lib/utils';
import { errorMessage } from '@/lib/api';
import type { Order, OrderStatus } from '@/types/api';

type StatusFilter = 'all' | 'pending' | 'preparing' | 'ready';
type TypeFilter = 'all' | 'dine-in' | 'take-out' | 'delivery';

const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'pending', 'preparing', 'ready'];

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

function KitchenDisplayInner() {
  const { data: stats } = useKitchenDashboard();
  const { data: queue, isLoading, refetch, isFetching, dataUpdatedAt } = useKitchenQueue();
  const updateStatus = useUpdateKitchenOrderStatus();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAllDay, setShowAllDay] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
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

  const pendingCount = (queue?.pending_orders?.length ?? 0) + (queue?.confirmed_orders?.length ?? 0);
  const preparingCount = queue?.preparing_orders?.length ?? 0;
  const readyCount = queue?.ready_orders?.length ?? 0;

  // All-Day Prep Summary: aggregate quantities across pending, confirmed, and preparing tickets
  const allDayItems = useMemo(() => {
    const map = new Map<string, number>();
    for (const order of allTickets) {
      if (order.status === 'ready' || order.status === 'completed' || order.status === 'cancelled') continue;
      for (const item of order.order_items ?? []) {
        const name = item.product?.name ?? `Item #${item.product_id}`;
        map.set(name, (map.get(name) ?? 0) + item.quantity);
      }
    }
    return [...map.entries()]
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty);
  }, [allTickets]);

  const statusCounts: Record<StatusFilter, number> = {
    all: allTickets.length,
    pending: pendingCount,
    preparing: preparingCount,
    ready: readyCount,
  };

  const visibleTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTickets.filter((order) => {
      if (statusFilter === 'pending' && order.status !== 'pending' && order.status !== 'confirmed') return false;
      if (statusFilter === 'preparing' && order.status !== 'preparing') return false;
      if (statusFilter === 'ready' && order.status !== 'ready') return false;
      if (typeFilter !== 'all' && String(order.order_type).toLowerCase() !== typeFilter) return false;
      if (!q) return true;
      const numMatch = order.order_number.toLowerCase().includes(q);
      const guestMatch = (order.user?.name ?? '').toLowerCase().includes(q);
      const dishMatch = (order.order_items ?? []).some((i) =>
        (i.product?.name ?? '').toLowerCase().includes(q),
      );
      return numMatch || guestMatch || dishMatch;
    });
  }, [allTickets, statusFilter, typeFilter, search]);

  useEffect(() => {
    if (prevTotalRef.current !== null && pendingCount > prevTotalRef.current && soundEnabled) {
      playChime();
    }
    prevTotalRef.current = pendingCount;
  }, [pendingCount, soundEnabled]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // Ignore fullscreen permissions failure
    }
  };

  const toggleItem = (key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleBump = async (order: Order, nextStatus: OrderStatus) => {
    setError(null);
    setBusyId(order.id);
    try {
      await updateStatus.mutateAsync({ id: order.id, status: nextStatus });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const updatedLabel = useMemo(() => {
    if (!dataUpdatedAt) return '';
    return new Intl.DateTimeFormat('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(dataUpdatedAt));
  }, [dataUpdatedAt]);

  return (
    <div className="container-page min-w-0 space-y-3 py-3 sm:space-y-5 sm:py-6">
      <Seo title="Kitchen Display System (KDS)" path="/staff/kitchen" />

      {/* Compact KDS Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-9 sm:rounded-2xl">
            <ChefHat className="size-4 sm:size-5" aria-hidden />
          </span>
          <h1 className="truncate font-display text-lg font-bold text-white sm:text-2xl">
            Kitchen KDS
          </h1>
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-brand-green" aria-hidden />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowAllDay((v) => !v)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors sm:h-9 sm:px-3.5',
              showAllDay
                ? 'border-brand-green bg-brand-green-dark text-white'
                : 'border-white/15 bg-white/5 text-white hover:bg-white/10',
            )}
          >
            <Layers className="size-3.5" aria-hidden />
            <span className="sm:hidden">Prep ({allDayItems.length})</span>
            <span className="hidden sm:inline">All-Day Prep ({allDayItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:h-9 sm:px-3.5"
          >
            {soundEnabled ? (
              <Bell className="size-3.5 text-brand-green" aria-hidden />
            ) : (
              <BellOff className="size-3.5 text-white/50" aria-hidden />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'Alerts' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="hidden h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-white hover:bg-white/10 md:inline-flex"
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            <span>{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh tickets"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:h-9 sm:px-3.5"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin text-brand-green')} aria-hidden />
            {updatedLabel && (
              <span className="hidden font-normal tabular-nums text-white/60 sm:inline">{updatedLabel}</span>
            )}
          </button>
        </div>
      </div>

      {/* Compact 4-Card KPI Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <div className="min-w-0 rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-3 text-white shadow-soft sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/75 sm:text-[11px]">
              Active Rail
            </span>
            <ChefHat className="size-3.5 shrink-0 text-white/80 sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight tabular-nums sm:text-2xl">
            {allTickets.length}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/80 sm:text-xs">
            Avg prep: {stats?.average_preparation_time ?? '—'}
          </p>
        </div>

        <div
          className={cn(
            'min-w-0 rounded-2xl border p-3 sm:p-4',
            (stats?.pending_orders ?? pendingCount) > 0
              ? 'border-amber-400/30 bg-amber-500/10'
              : 'border-white/10 bg-white/5',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/60 sm:text-[11px]">
              Pending Food
            </span>
            <Flame className="size-3.5 shrink-0 text-amber-300 sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight tabular-nums text-white sm:text-2xl">
            {stats?.pending_orders ?? pendingCount}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/55 sm:text-xs">
            Waiting to fire
          </p>
        </div>

        <div
          className={cn(
            'min-w-0 rounded-2xl border p-3 sm:p-4',
            (stats?.preparing_orders ?? preparingCount) > 0
              ? 'border-sky-400/30 bg-sky-500/10'
              : 'border-white/10 bg-white/5',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/60 sm:text-[11px]">
              Preparing
            </span>
            <Clock className="size-3.5 shrink-0 text-sky-300 sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight tabular-nums text-white sm:text-2xl">
            {stats?.preparing_orders ?? preparingCount}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/55 sm:text-xs">
            {readyCount} ready to serve
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/60 sm:text-[11px]">
              Completed Today
            </span>
            <CheckCircle2 className="size-3.5 shrink-0 text-brand-green sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight tabular-nums text-white sm:text-2xl">
            {stats?.completed_today ?? 0}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/55 sm:text-xs">
            {stats?.total_food_orders_today ?? 0} total food
          </p>
        </div>
      </div>

      {/* Collapsible All-Day Prep Summary */}
      {showAllDay && (
        <section className="rounded-2xl border border-white/10 bg-white/4 p-3.5 sm:rounded-3xl sm:p-5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white sm:text-lg">
              All-Day Dish Prep Summary
            </h2>
            <span className="text-[11px] text-white/55">Pending &amp; preparing tickets</span>
          </div>
          {allDayItems.length === 0 ? (
            <p className="text-xs text-white/50">No dishes waiting to be fired right now.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {allDayItems.map((entry) => (
                <div
                  key={entry.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-brand-black px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <span className="rounded-full bg-brand-green px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                    {entry.qty}×
                  </span>
                  <span>{entry.name}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Interactive KDS Filter Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <ScrollStrip fadeFrom="dark" className="min-w-0 flex-1" contentClassName="pb-0.5">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold capitalize transition-colors',
                statusFilter === f
                  ? 'bg-brand-green-dark text-white'
                  : 'border border-white/15 bg-white/5 text-white/75 hover:bg-white/10',
              )}
            >
              <span>{f}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  statusFilter === f ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60',
                )}
              >
                {statusCounts[f]}
              </span>
            </button>
          ))}
        </ScrollStrip>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
            aria-label="Filter order type"
            className="h-8 rounded-full border border-white/15 bg-brand-black px-3 text-xs font-semibold capitalize text-white focus:border-brand-green focus:outline-none sm:h-9"
          >
            <option value="all">All Types</option>
            <option value="dine-in">Dine-in</option>
            <option value="take-out">Take-out</option>
            <option value="delivery">Delivery</option>
          </select>

          <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/45" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket or dish"
              aria-label="Search kitchen tickets"
              className="h-8 w-full rounded-full border border-white/15 bg-white/5 pr-3 pl-9 text-xs text-white placeholder:text-white/45 focus:border-brand-green focus:outline-none sm:h-9"
            />
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-60 rounded-3xl bg-white/10" />
          ))}
        </div>
      ) : visibleTickets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 px-4 py-6 text-center sm:rounded-3xl sm:py-12">
          <ChefHat className="mx-auto size-10 text-brand-green" aria-hidden />
          <p className="mt-3 font-display text-xl font-bold text-white sm:text-2xl">
            {allTickets.length === 0 ? 'Kitchen rail is clear' : 'No tickets match your filters'}
          </p>
          <p className="mt-1 text-xs text-white/60 sm:text-sm">
            {allTickets.length === 0
              ? 'New food tickets will appear here automatically every 10 seconds.'
              : 'Try clearing your search or selecting another status filter.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {visibleTickets.map((order) => {
            const mins = elapsedMinutes(order.created_at, nowMs);
            const isCritical = mins > 20;
            const headerBg = isCritical
              ? 'bg-red-600'
              : mins >= 10
                ? 'bg-amber-600'
                : 'bg-brand-green-dark';
            const action = nextKitchenAction(order.status);
            const items = order.order_items ?? [];
            const platedCount = items.reduce(
              (sum, item) => sum + (checkedItems[`${order.id}-${item.id}`] ? 1 : 0),
              0,
            );
            const pct = items.length > 0 ? Math.round((platedCount / items.length) * 100) : 0;

            return (
              <motion.article
                key={order.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/15 bg-white/5 sm:rounded-3xl"
              >
                <header className={cn('flex items-center justify-between gap-2 px-3.5 py-2.5 text-white sm:px-4 sm:py-3', headerBg)}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-display text-base font-bold sm:text-lg">
                        {order.order_number}
                      </p>
                      {(order.is_vip_order || order.discount_type === 'arbiter_pass' || order.user?.vip?.is_active) && (
                        <VipBadge size="xs" />
                      )}
                    </div>
                    <p className="truncate text-[10px] uppercase tracking-wider text-white/85 sm:text-[11px]">
                      {order.user?.name ? `${order.user.name} · ` : ''}
                      {order.order_type} · {order.status}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full bg-black/30 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums sm:text-sm',
                      isCritical && 'animate-pulse',
                    )}
                  >
                    {mins}m
                  </span>
                </header>

                {/* Plating progress bar */}
                {items.length > 0 && (
                  <div className="border-b border-white/10 bg-black/15 px-3.5 py-1.5 sm:px-4">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      <span>Plating</span>
                      <span className={cn('tabular-nums', platedCount === items.length && 'text-brand-green')}>
                        {platedCount}/{items.length} done
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-brand-green transition-all duration-200"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Tap-to-check dish items */}
                <ul className="flex-1 space-y-1.5 p-3 sm:p-4">
                  {items.map((item) => {
                    const key = `${order.id}-${item.id}`;
                    const isPlated = Boolean(checkedItems[key]);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => toggleItem(key)}
                          aria-pressed={isPlated}
                          className={cn(
                            'flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors sm:text-sm',
                            isPlated
                              ? 'border-brand-green/35 bg-brand-green-dark/25 text-white/60 line-through'
                              : 'border-white/10 bg-white/4 text-white hover:bg-white/10',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-md border transition-colors',
                              isPlated
                                ? 'border-brand-green bg-brand-green text-white'
                                : 'border-white/30 bg-transparent',
                            )}
                            aria-hidden
                          >
                            {isPlated && <Check className="size-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start gap-1.5">
                              <Badge
                                tone={isPlated ? 'green' : 'light'}
                                className="shrink-0 px-1.5 py-0.5 font-mono text-[10px] tabular-nums no-underline"
                              >
                                {item.quantity}×
                              </Badge>
                              <span className="wrap-break-word font-semibold">
                                {item.product?.name ?? `Item #${item.product_id}`}
                              </span>
                            </div>
                            {(() => {
                              const comp = extractComplimentaryDetails(item.customizations);
                              return comp ? (
                                <p className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#d9b15e]/20 px-2 py-0.5 text-[10px] font-bold text-[#f3d88e] ring-1 ring-[#d9b15e]/40 no-underline">
                                  {comp.source === 'birthday_drink' ? 'BIRTHDAY FREE' : 'FREE PERK'} · {comp.label}
                                  {comp.claimCode ? ` (${comp.claimCode})` : ''}
                                </p>
                              ) : null;
                            })()}
                            {(() => {
                              const chips = formatModifierChips(item.customizations);
                              return chips.length > 0 ? (
                                <p className="mt-1 text-[11px] font-semibold text-sky-200 no-underline">
                                  {chips.join(' · ')}
                                </p>
                              ) : null;
                            })()}
                            {(() => {
                              const combo = extractComboDetails(item.customizations);
                              return combo ? (
                                <p className="mt-1 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 no-underline">
                                  COMBO · Include {combo.soup} (Barista: {combo.drinkSize} {combo.drinkName})
                                </p>
                              ) : null;
                            })()}
                            {item.special_instructions && (
                              <p className="mt-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 no-underline">
                                Note: {item.special_instructions}
                              </p>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {order.notes && (
                  <p className="mx-3 mb-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200 sm:mx-4 sm:mb-3">
                    {order.notes}
                  </p>
                )}

                {action && (
                  <div className="border-t border-white/10 p-2.5 sm:p-3">
                    <Button
                      loading={busyId === order.id}
                      onClick={() => void handleBump(order, action.next)}
                      className="h-10 w-full text-xs sm:text-sm"
                    >
                      <action.Icon className="size-4" aria-hidden /> {action.label}
                    </Button>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function KitchenDisplayPage() {
  return (
    <StationDutyGate station="kitchen" title="Kitchen KDS">
      <KitchenDisplayInner />
    </StationDutyGate>
  );
}
