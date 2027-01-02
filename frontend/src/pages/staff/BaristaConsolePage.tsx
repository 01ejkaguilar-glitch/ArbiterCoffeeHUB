import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  ExternalLink,
  Leaf,
  MapPin,
  Minus,
  Navigation,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { FeaturedOriginModal, getShopTodayIso } from '@/components/manage/FeaturedOriginModal';
import { StationDutyGate } from '@/components/staff/StationDutyGate';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { BirthMonthBadge, VipBadge } from '@/components/ui/VipBadge';
import { useDailyFeaturedOrigins } from '@/lib/manageQueries';
import {
  useBaristaBeans,
  useBaristaDashboard,
  useBaristaQueue,
  useUpdateBaristaOrderStatus,
  useUpdateBeanStock,
} from '@/lib/staffQueries';
import { formatTime } from '@/lib/hours';
import { formatDistance } from '@/lib/geofence';
import { addressDistanceFromShop, googleMapsDirectionsUrl } from '@/lib/googleMaps';
import { extractComboDetails } from '@/lib/comboSet';
import { extractComplimentaryDetails, formatModifierChips } from '@/lib/productCustomizations';
import { cn, elapsedMinutes, formatPrice, playChime } from '@/lib/utils';
import { deleteData, errorMessage } from '@/lib/api';
import type { DailyFeaturedOrigin, Order, OrderStatus } from '@/types/api';

type TypeFilter = 'all' | 'dine-in' | 'take-out' | 'delivery';
const TYPE_FILTERS: readonly TypeFilter[] = ['all', 'dine-in', 'take-out', 'delivery'];

function TicketCard({
  order,
  nowMs,
  busy,
  checkedItems,
  onToggleItem,
  onTransition,
}: {
  order: Order;
  nowMs: number;
  busy: boolean;
  checkedItems: Record<string, boolean>;
  onToggleItem: (key: string) => void;
  onTransition: (id: number, status: OrderStatus) => void;
}) {
  const mins = elapsedMinutes(order.created_at, nowMs);
  const urgency = mins > 15 ? 'critical' : mins > 8 ? 'warn' : 'ok';
  const ageClasses =
    urgency === 'critical'
      ? 'animate-pulse bg-red-500/25 text-red-200 ring-1 ring-red-400/40'
      : urgency === 'warn'
        ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/30'
        : 'bg-brand-green/20 text-brand-green ring-1 ring-brand-green/30';
  const stripColor =
    urgency === 'critical' ? 'bg-red-500' : urgency === 'warn' ? 'bg-amber-400' : 'bg-brand-green';

  const items = order.order_items ?? [];
  const checkedCount = items.reduce(
    (sum, item) => sum + (checkedItems[`${order.id}-${item.id}`] ? 1 : 0),
    0,
  );
  const pct = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0;

  const isVip = Boolean(
    order.is_vip_order || order.discount_type === 'arbiter_pass' || order.user?.vip?.is_active,
  );
  const isBirthMonth = Boolean(order.user?.vip?.birth_month_eligible);
  const vipSavings =
    order.discount_type === 'arbiter_pass' ? Number(order.discount_amount ?? 0) : 0;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white/6 shadow-soft',
        isVip ? 'border-[#d9b15e]/45' : 'border-white/10',
      )}
    >
      <div className={cn('h-1 w-full', isVip ? 'bg-[#d9b15e]' : stripColor)} aria-hidden />

      <div className="p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate font-display text-base font-bold text-white sm:text-lg">
                {order.order_number}
              </p>
              {isVip && <VipBadge size="xs" />}
              {isBirthMonth && <BirthMonthBadge compact />}
            </div>
            <p className="truncate text-[11px] capitalize text-white/60">
              {order.user?.name ? `${order.user.name} · ` : ''}
              {order.order_type} · {order.payment_method}
              {vipSavings > 0 && (
                <span className="ml-1.5 font-semibold text-[#f3d88e] normal-case">
                  · VIP -{formatPrice(vipSavings)}
                </span>
              )}
            </p>
          </div>
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums',
              ageClasses,
            )}
          >
            <Clock className="size-3" aria-hidden />
            {mins}m
          </span>
        </div>

        {/* Checklist progress */}
        {items.length > 0 && (
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/50">
              <span>Checklist</span>
              <span className={cn('tabular-nums', checkedCount === items.length && 'text-brand-green')}>
                {checkedCount}/{items.length} ready
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-brand-green transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Tap-to-check drink items */}
        <ul className="mt-2.5 space-y-1.5">
          {items.map((item) => {
            const key = `${order.id}-${item.id}`;
            const isChecked = Boolean(checkedItems[key]);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onToggleItem(key)}
                  aria-pressed={isChecked}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors sm:text-sm',
                    isChecked
                      ? 'border-brand-green/35 bg-brand-green-dark/25 text-white/60 line-through'
                      : 'border-white/10 bg-white/4 text-white hover:bg-white/10',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-md border transition-colors',
                      isChecked
                        ? 'border-brand-green bg-brand-green text-white'
                        : 'border-white/30 bg-transparent',
                    )}
                    aria-hidden
                  >
                    {isChecked && <Check className="size-3" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="wrap-break-word font-medium">
                      <span className={cn('font-bold tabular-nums', isChecked ? 'text-brand-green/70' : 'text-brand-green')}>
                        {item.quantity}×
                      </span>{' '}
                      {item.product?.name ?? `Item #${item.product_id}`}
                    </p>
                    {(() => {
                      const comp = extractComplimentaryDetails(item.customizations);
                      return comp ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 rounded-lg bg-[#d9b15e]/20 px-2 py-0.5 text-[10px] font-bold text-[#f3d88e] ring-1 ring-[#d9b15e]/40 no-underline">
                          {comp.source === 'birthday_drink' ? 'BIRTHDAY FREE' : 'FREE PERK'} · {comp.label}
                          {comp.claimCode ? ` (${comp.claimCode})` : ''}
                        </p>
                      ) : null;
                    })()}
                    {(() => {
                      const chips = formatModifierChips(item.customizations);
                      return chips.length > 0 ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-sky-200 no-underline">
                          {chips.join(' · ')}
                        </p>
                      ) : null;
                    })()}
                    {(() => {
                      const combo = extractComboDetails(item.customizations);
                      return combo ? (
                        <p className="mt-0.5 rounded-lg bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 no-underline">
                          COMBO · Prepare {combo.drinkSize} {combo.drinkName} (w/ {combo.soup})
                        </p>
                      ) : null;
                    })()}
                    {item.special_instructions && (
                      <p className="mt-0.5 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-200 no-underline">
                        Note: {item.special_instructions}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        {order.order_type === 'delivery' && order.delivery_address && (
          <div className="mt-2.5 flex items-start justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-start gap-1.5">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-emerald-300" aria-hidden />
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {order.delivery_address.street}, {order.delivery_address.city}
                </p>
                {order.delivery_address.landmark && (
                  <p className="truncate text-[11px] text-emerald-100/85">
                    Landmark: {order.delivery_address.landmark}
                  </p>
                )}
                {(() => {
                  const dist = addressDistanceFromShop(order.delivery_address);
                  return dist !== null ? (
                    <p className="text-[11px] font-medium text-emerald-300 tabular-nums">
                      {formatDistance(dist)} from shop
                    </p>
                  ) : null;
                })()}
              </div>
            </div>
            {order.delivery_address.latitude != null && order.delivery_address.longitude != null && (
              <a
                href={googleMapsDirectionsUrl(
                  order.delivery_address.latitude,
                  order.delivery_address.longitude,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-brand-green px-2.5 text-[11px] font-semibold text-white hover:bg-brand-green-dark"
              >
                <Navigation className="size-3" aria-hidden />
                Navigate
                <ExternalLink className="size-2.5" aria-hidden />
              </a>
            )}
          </div>
        )}

        {order.notes && (
          <p className="mt-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-200">
            {order.notes}
          </p>
        )}

        <div className="mt-3 pt-1">
          {(order.status === 'pending' || order.status === 'confirmed') && (
            <Button
              size="sm"
              loading={busy}
              className="h-9 w-full text-xs sm:h-10 sm:text-sm"
              onClick={() => onTransition(order.id, 'preparing')}
            >
              <Coffee className="size-3.5" aria-hidden /> Start Brewing
            </Button>
          )}
          {order.status === 'preparing' && (
            <Button
              size="sm"
              loading={busy}
              className="h-9 w-full text-xs sm:h-10 sm:text-sm"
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
              className="h-9 w-full text-xs sm:h-10 sm:text-sm"
              onClick={() => onTransition(order.id, 'completed')}
            >
              <Check className="size-3.5" aria-hidden /> Complete
            </Button>
          )}
        </div>
      </div>
    </motion.article>
  );
}

function BaristaConsoleInner() {
  const queryClient = useQueryClient();
  const shopToday = useMemo(() => getShopTodayIso(), []);
  const { data: stats } = useBaristaDashboard();
  const { data: queue, isLoading, refetch, isFetching, dataUpdatedAt } = useBaristaQueue();
  const updateStatus = useUpdateBaristaOrderStatus();
  const { data: beans = [] } = useBaristaBeans();
  const { data: scheduledOrigins = [] } = useDailyFeaturedOrigins(shopToday);
  const updateBeanStock = useUpdateBeanStock();

  const todaysOrigins = useMemo(
    () => scheduledOrigins.filter((o) => String(o.feature_date).slice(0, 10) === shopToday),
    [scheduledOrigins, shopToday],
  );

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showBeans, setShowBeans] = useState(false);
  const [showOriginModal, setShowOriginModal] = useState(false);
  const [editingOrigin, setEditingOrigin] = useState<DailyFeaturedOrigin | null>(null);
  const [defaultOriginBeanId, setDefaultOriginBeanId] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');
  const [mobileCol, setMobileCol] = useState<'new' | 'preparing' | 'ready'>('new');
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);
  const prevPendingRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  const rawNewOrders = useMemo(
    () => [...(queue?.pending_orders ?? []), ...(queue?.confirmed_orders ?? [])],
    [queue],
  );
  const rawPreparingOrders = queue?.preparing_orders ?? [];
  const rawReadyOrders = queue?.ready_orders ?? [];
  const rawCancelRequestOrders = queue?.cancellation_requested_orders ?? [];
  const allActiveOrders = useMemo(
    () => [...rawNewOrders, ...rawPreparingOrders, ...rawReadyOrders],
    [rawNewOrders, rawPreparingOrders, rawReadyOrders],
  );

  const lowBeanCount = useMemo(
    () => beans.filter((b) => (b.stock_quantity ?? 0) < 10).length,
    [beans],
  );

  const typeCounts = useMemo(() => {
    const counts: Record<TypeFilter, number> = {
      all: allActiveOrders.length,
      'dine-in': 0,
      'take-out': 0,
      delivery: 0,
    };
    for (const o of allActiveOrders) {
      const t = String(o.order_type).toLowerCase() as TypeFilter;
      if (t in counts) counts[t] += 1;
    }
    return counts;
  }, [allActiveOrders]);

  const filterList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list: Order[]) =>
      list.filter((o) => {
        if (typeFilter !== 'all' && String(o.order_type).toLowerCase() !== typeFilter) return false;
        if (!q) return true;
        const orderMatch = o.order_number.toLowerCase().includes(q);
        const customerMatch = (o.user?.name ?? '').toLowerCase().includes(q);
        const itemMatch = (o.order_items ?? []).some((i) =>
          (i.product?.name ?? '').toLowerCase().includes(q),
        );
        return orderMatch || customerMatch || itemMatch;
      });
  }, [typeFilter, search]);

  const newOrders = useMemo(() => filterList(rawNewOrders), [filterList, rawNewOrders]);
  const preparingOrders = useMemo(() => filterList(rawPreparingOrders), [filterList, rawPreparingOrders]);
  const readyOrders = useMemo(() => filterList(rawReadyOrders), [filterList, rawReadyOrders]);
  const cancelRequestOrders = useMemo(() => filterList(rawCancelRequestOrders), [filterList, rawCancelRequestOrders]);

  useEffect(() => {
    const count = rawNewOrders.length;
    if (prevPendingRef.current !== null && count > prevPendingRef.current && soundEnabled) {
      playChime();
    }
    prevPendingRef.current = count;
  }, [rawNewOrders.length, soundEnabled]);

  const toggleItem = (key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleTransition = async (id: number, status: OrderStatus) => {
    setActionError(null);
    setBusyId(id);
    try {
      await updateStatus.mutateAsync({ id, status });
    } catch (err) {
      setActionError(errorMessage(err));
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
      <Seo title="Barista Console" path="/staff/barista" />

      {/* Compact Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-brand-green" aria-hidden />
          <h1 className="truncate font-display text-lg font-bold text-white sm:text-2xl">
            Barista Console
          </h1>
          <span className="hidden rounded-full border border-brand-green/30 bg-brand-green/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-green sm:inline-flex">
            Live · 10s
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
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
            onClick={() => setShowBeans((v) => !v)}
            className={cn(
              'relative inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors sm:h-9 sm:px-3.5',
              showBeans
                ? 'border-brand-green bg-brand-green-dark text-white'
                : 'border-white/15 bg-white/5 text-white hover:bg-white/10',
            )}
          >
            <Leaf className="size-3.5" aria-hidden />
            <span>Beans ({beans.length})</span>
            {lowBeanCount > 0 && (
              <span
                className="absolute -top-1 -right-1 size-2.5 rounded-full bg-amber-400 ring-2 ring-brand-black"
                aria-label={`${lowBeanCount} low stock beans`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => void refetch()}
            aria-label="Refresh queue"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:h-9 sm:px-3.5"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin text-brand-green')} aria-hidden />
            {updatedLabel && (
              <span className="hidden font-normal tabular-nums text-white/60 sm:inline">{updatedLabel}</span>
            )}
          </button>
        </div>
      </div>

      {/* Compact 4-Card KPI Bento Grid */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <div className="min-w-0 rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-3 text-white shadow-soft sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/75 sm:text-[11px]">
              Active Queue
            </span>
            <Coffee className="size-3.5 shrink-0 text-white/80 sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 font-display text-xl font-bold leading-tight tabular-nums sm:text-2xl">
            {allActiveOrders.length}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/80 sm:text-xs">
            Avg prep: {stats?.average_preparation_time ?? '—'}
          </p>
        </div>

        <div
          className={cn(
            'min-w-0 rounded-2xl border p-3 sm:p-4',
            (stats?.preparing_orders ?? rawPreparingOrders.length) > 0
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
            {stats?.preparing_orders ?? rawPreparingOrders.length}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/55 sm:text-xs">
            {rawNewOrders.length} waiting to start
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
            {rawReadyOrders.length} ready for handoff
          </p>
        </div>

        <div className="min-w-0 rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-white/60 sm:text-[11px]">
              Revenue Today
            </span>
            <TrendingUp className="size-3.5 shrink-0 text-brand-green sm:size-4" aria-hidden />
          </div>
          <p className="mt-1 truncate font-display text-xl font-bold leading-tight tabular-nums text-white sm:text-2xl">
            {formatPrice(stats?.total_revenue_today ?? 0)}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-white/55 sm:text-xs">
            Drinks &amp; POS bar
          </p>
        </div>
      </div>

      {/* Collapsible Bean Stock & Today's Origin Panel */}
      {showBeans && (
        <section className="space-y-4 rounded-2xl border border-white/10 bg-white/4 p-3.5 sm:rounded-3xl sm:p-5">
          {/* Today's Serving Origin (Home Page) */}
          <div className="rounded-2xl border border-brand-green/30 bg-brand-green-dark/15 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-4 text-brand-green" aria-hidden />
                <h2 className="font-display text-sm font-bold text-white sm:text-base">
                  Today&apos;s Origin on Home Page
                </h2>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setEditingOrigin(null);
                  setDefaultOriginBeanId(null);
                  setShowOriginModal(true);
                }}
                disabled={beans.length === 0}
                className="h-8 px-3 text-xs"
              >
                <Plus className="size-3.5" aria-hidden /> Set Today&apos;s Origin
              </Button>
            </div>

            {todaysOrigins.length === 0 ? (
              <p className="mt-2 text-xs text-white/65">
                No bean origin scheduled for today yet. Tap &ldquo;Set Today&apos;s Origin&rdquo; to display today&apos;s serving bean on the Home Page.
              </p>
            ) : (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {todaysOrigins.map((origin) => (
                  <div
                    key={origin.id}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-brand-black/80 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {origin.coffee_bean?.name ?? `Bean #${origin.coffee_bean_id}`}
                      </p>
                      <p className="text-[11px] text-emerald-300 tabular-nums">
                        {origin.start_time && origin.end_time
                          ? `${formatTime(origin.start_time.slice(0, 5))} – ${formatTime(origin.end_time.slice(0, 5))}`
                          : 'All operating hours'}
                        {!origin.is_active && ' · Paused'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOrigin(origin);
                          setDefaultOriginBeanId(null);
                          setShowOriginModal(true);
                        }}
                        aria-label="Edit today's origin"
                        className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                      >
                        <Pencil className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteData(`/barista/featured-origins/${origin.id}`)
                            .then(() =>
                              Promise.all([
                                queryClient.invalidateQueries({ queryKey: ['manage', 'featured-origins'] }),
                                queryClient.invalidateQueries({ queryKey: ['featured-origins', 'today'] }),
                              ]),
                            )
                            .catch((err) => setActionError(errorMessage(err)));
                        }}
                        aria-label="Remove today's origin"
                        className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-red-500/30 hover:text-red-200"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-white sm:text-lg">Coffee Bean Stock</h2>
            {lowBeanCount > 0 && (
              <Badge tone="muted" className="bg-amber-500/20 text-amber-200">
                {lowBeanCount} low (&lt;10)
              </Badge>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {beans.map((b) => {
              const qty = b.stock_quantity ?? 0;
              const isLow = qty < 10;
              return (
                <div
                  key={b.id}
                  className={cn(
                    'flex min-w-0 flex-col gap-2 rounded-2xl border p-3',
                    isLow ? 'border-amber-400/35 bg-amber-500/10' : 'border-white/10 bg-brand-black',
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-white">{b.name}</p>
                    <span className={cn('shrink-0 text-sm font-bold tabular-nums', isLow ? 'text-amber-300' : 'text-brand-green')}>
                      {qty}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[11px] text-white/55">{b.origin_country}</p>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={qty <= 0 || updateBeanStock.isPending}
                        onClick={() => updateBeanStock.mutate({ id: b.id, stock_quantity: Math.max(0, qty - 1) })}
                        className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-40"
                        aria-label={`Decrease ${b.name} stock`}
                      >
                        <Minus className="size-3" />
                      </button>
                      <button
                        type="button"
                        disabled={updateBeanStock.isPending}
                        onClick={() => updateBeanStock.mutate({ id: b.id, stock_quantity: qty + 1 })}
                        className="flex size-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                        aria-label={`Increase ${b.name} stock`}
                      >
                        <Plus className="size-3" />
                      </button>
                      <button
                        type="button"
                        disabled={updateBeanStock.isPending}
                        onClick={() => updateBeanStock.mutate({ id: b.id, stock_quantity: qty + 5 })}
                        className="h-7 rounded-full bg-brand-green/25 px-2 text-[11px] font-bold text-brand-green hover:bg-brand-green/35"
                        aria-label={`Add 5 to ${b.name} stock`}
                      >
                        +5
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive Queue Filter Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <ScrollStrip fadeFrom="dark" className="min-w-0 flex-1" contentClassName="pb-0.5">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setTypeFilter(f)}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold capitalize transition-colors',
                typeFilter === f
                  ? 'bg-brand-green-dark text-white'
                  : 'border border-white/15 bg-white/5 text-white/75 hover:bg-white/10',
              )}
            >
              <span>{f}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  typeFilter === f ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60',
                )}
              >
                {typeCounts[f]}
              </span>
            </button>
          ))}
        </ScrollStrip>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-white/45" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order, guest, or drink"
            aria-label="Search barista queue"
            className="h-8 w-full rounded-full border border-white/15 bg-white/5 pr-3 pl-9 text-xs text-white placeholder:text-white/45 focus:border-brand-green focus:outline-none sm:h-9"
          />
        </div>
      </div>

      {actionError && (
        <div role="alert" className="rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-200">
          {actionError}
        </div>
      )}

      {cancelRequestOrders.length > 0 && (
        <section
          aria-label="Cancellation requests"
          className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-3.5 sm:rounded-3xl sm:p-4"
        >
          <div className="mb-2.5 flex items-center gap-2 text-amber-200">
            <AlertTriangle className="size-4 shrink-0 text-amber-300" aria-hidden />
            <h2 className="font-display text-sm font-bold sm:text-base">
              Cancellation Requests ({cancelRequestOrders.length})
            </h2>
          </div>
          <div className="grid gap-2.5 md:grid-cols-2">
            {cancelRequestOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-red-400/25 bg-brand-black/60 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate font-display text-sm font-bold text-white sm:text-base">
                      {order.order_number}
                    </p>
                    {(order.is_vip_order || order.discount_type === 'arbiter_pass' || order.user?.vip?.is_active) && (
                      <VipBadge size="xs" />
                    )}
                    {order.user?.vip?.birth_month_eligible && <BirthMonthBadge compact />}
                  </div>
                  <p className="truncate text-xs text-white/65 capitalize">
                    {order.user?.name ? `${order.user.name} · ` : ''}
                    {order.order_type} · {formatPrice(order.total_amount)}
                  </p>
                  {order.notes && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-amber-200/90">{order.notes}</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busyId === order.id}
                    disabled={busyId === order.id}
                    onClick={() => void handleTransition(order.id, 'cancelled')}
                    className="h-8 border border-red-400/40 bg-red-500/20 px-3 text-xs text-red-100 hover:bg-red-500/35"
                  >
                    <XCircle className="size-3.5" aria-hidden /> Approve Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="light"
                    loading={busyId === order.id}
                    disabled={busyId === order.id}
                    onClick={() => void handleTransition(order.id, 'preparing')}
                    className="h-8 px-3 text-xs"
                  >
                    <Coffee className="size-3.5" aria-hidden /> Resume Prep
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mobile column switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-full border border-white/15 bg-white/5 p-1 lg:hidden">
        {(
          [
            ['new', 'New', newOrders.length],
            ['preparing', 'Prep', preparingOrders.length],
            ['ready', 'Ready', readyOrders.length],
          ] as const
        ).map(([k, label, count]) => (
          <button
            key={k}
            type="button"
            onClick={() => setMobileCol(k)}
            className={cn(
              'inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors',
              mobileCol === k ? 'bg-brand-green-dark text-white' : 'text-white/70 hover:text-white',
            )}
          >
            <span>{label}</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                mobileCol === k ? 'bg-white/20 text-white' : 'bg-white/10 text-white/60',
              )}
            >
              {count}
            </span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
          <Skeleton className="h-64 rounded-3xl bg-white/10" />
          <Skeleton className="h-64 rounded-3xl bg-white/10" />
          <Skeleton className="h-64 rounded-3xl bg-white/10" />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
          {[
            { key: 'new', title: 'New & Confirmed', items: newOrders, tone: 'light' as const },
            { key: 'preparing', title: 'Preparing', items: preparingOrders, tone: 'light' as const },
            { key: 'ready', title: 'Ready for Handoff', items: readyOrders, tone: 'green' as const },
          ].map((col) => (
            <section
              key={col.key}
              className={cn(
                'flex min-w-0 flex-col gap-3 rounded-2xl border border-white/10 bg-white/3 p-3 sm:rounded-3xl sm:p-4',
                mobileCol !== col.key && 'hidden lg:flex',
              )}
            >
              <div className="flex items-center justify-between px-1">
                <h2 className="font-display text-base font-bold sm:text-lg">{col.title}</h2>
                <Badge tone={col.tone}>{col.items.length}</Badge>
              </div>
              {col.items.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/10 py-6 text-center text-xs text-white/45 sm:py-10 sm:text-sm">
                  No orders in this column
                </p>
              ) : (
                col.items.map((order) => (
                  <TicketCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    busy={busyId === order.id}
                    checkedItems={checkedItems}
                    onToggleItem={toggleItem}
                    onTransition={handleTransition}
                  />
                ))
              )}
            </section>
          ))}
        </div>
      )}

      <FeaturedOriginModal
        open={showOriginModal}
        onClose={() => {
          setShowOriginModal(false);
          setEditingOrigin(null);
          setDefaultOriginBeanId(null);
        }}
        beans={beans}
        editing={editingOrigin}
        defaultBeanId={defaultOriginBeanId}
        defaultDate={shopToday}
      />
    </div>
  );
}

export default function BaristaConsolePage() {
  return (
    <StationDutyGate station="barista" title="Barista Queue">
      <BaristaConsoleInner />
    </StationDutyGate>
  );
}
