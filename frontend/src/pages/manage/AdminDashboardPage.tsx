import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Coffee,
  Crown,
  FileSpreadsheet,
  Inbox,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { AdminPalateDemandCard } from '@/components/manage/AdminPalateDemandCard';
import {
  InteractiveDonutChart,
  MiniSparkline,
  RevenueTrendChart,
  buildContinuousSeries,
  type DonutDatum,
} from '@/components/manage/DashboardCharts';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import {
  useAdminAnalyticsDashboard,
  useAdminContacts,
  useAdminDashboardStats,
  useAdminInquiries,
  useLowStockItems,
  useSalesAnalytics,
  useWorkforceLeaveRequests,
} from '@/lib/manageQueries';
import { cn, formatDate, formatPrice } from '@/lib/utils';

const RANGE_OPTIONS = [7, 14, 30, 90] as const;
const ORDER_FILTERS = ['all', 'pending', 'preparing', 'ready', 'completed', 'cancelled'] as const;
type OrderFilter = (typeof ORDER_FILTERS)[number];
type BreakdownTab = 'order_type' | 'payment' | 'status';
type PerformerTab = 'products' | 'categories';

const CHART_PALETTE = ['#006837', '#009245', '#16a34a', '#111827', '#d97706', '#6b7280'];

const STATUS_COLORS: Record<string, string> = {
  completed: '#006837',
  ready: '#009245',
  preparing: '#0284c7',
  confirmed: '#0f766e',
  pending: '#d97706',
  cancelled: '#dc2626',
};

const cardMotion = (delay: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.28, delay },
});

function extractOrderCustomerName(order: { user?: { name?: string | null } | null; notes?: string | null }): string {
  if (order.user?.name) return order.user.name;
  const match = order.notes?.match(/Customer:\s*([^|]+)/);
  if (match?.[1]?.trim()) return match[1].trim();
  return 'Walk-in guest';
}

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const isFetching = useIsFetching({ queryKey: ['manage'] }) > 0;

  const [days, setDays] = useState<number>(14);
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const [chartMode, setChartMode] = useState<'area' | 'bar'>('area');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownTab>('order_type');
  const [performerTab, setPerformerTab] = useState<PerformerTab>('products');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());

  const { data: overview, isLoading: loadingOverview } = useAdminAnalyticsDashboard();
  const { data: stats, isLoading: loadingStats } = useAdminDashboardStats();
  const { data: sales, isLoading: loadingSales } = useSalesAnalytics(days);
  const { data: lowStock = [] } = useLowStockItems();
  const { data: leaves = [] } = useWorkforceLeaveRequests();
  const { data: contacts = [] } = useAdminContacts();
  const { data: inquiries = [] } = useAdminInquiries();

  const handleRefresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['manage'] });
    setLastUpdated(new Date());
  };

  const pendingLeaves = useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves],
  );

  const inboxCount = contacts.length + inquiries.length;

  const daily = useMemo(() => sales?.daily_sales ?? [], [sales]);
  const sparkPoints = useMemo(
    () => buildContinuousSeries(7, daily).map((p) => p.revenue),
    [daily],
  );

  const periodStats = useMemo(() => {
    const series = buildContinuousSeries(days, daily);
    let peakVal = 0;
    let peakLabel = '—';
    let totalRev = 0;
    for (const pt of series) {
      totalRev += pt.revenue;
      if (pt.revenue > peakVal) {
        peakVal = pt.revenue;
        peakLabel = pt.shortLabel;
      }
    }
    return {
      peakVal,
      peakLabel,
      dailyAvg: days > 0 ? totalRev / days : 0,
    };
  }, [days, daily]);

  const donutItems = useMemo<DonutDatum[]>(() => {
    if (breakdownTab === 'order_type') {
      return (sales?.order_type_breakdown ?? []).map((row, idx) => ({
        key: row.order_type,
        label: row.order_type.replace(/-/g, ' '),
        count: Number(row.count ?? 0),
        total: Number(row.total ?? 0),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));
    }
    if (breakdownTab === 'payment') {
      return (sales?.payment_method_breakdown ?? []).map((row, idx) => ({
        key: row.payment_method,
        label: row.payment_method.toUpperCase(),
        count: Number(row.count ?? 0),
        total: Number(row.total ?? 0),
        color: CHART_PALETTE[idx % CHART_PALETTE.length],
      }));
    }
    return (sales?.ordersByStatus ?? []).map((row, idx) => ({
      key: row.status,
      label: row.status,
      count: Number(row.count ?? 0),
      total: Number(row.total ?? 0),
      color: STATUS_COLORS[row.status] ?? CHART_PALETTE[idx % CHART_PALETTE.length],
    }));
  }, [breakdownTab, sales]);

  const topProducts = useMemo(() => (sales?.topProducts ?? []).slice(0, 6), [sales]);
  const topCategories = useMemo(() => (sales?.revenueByCategory ?? []).slice(0, 6), [sales]);
  const maxProductRev = Math.max(
    1,
    ...topProducts.map((p) => Number(p.revenue ?? p.total_revenue ?? 0)),
  );
  const maxCatRev = Math.max(
    1,
    ...topCategories.map((c) => Number(c.revenue ?? 0)),
  );

  const recentOrders = useMemo(() => {
    const all = stats?.recentOrders ?? [];
    if (orderFilter === 'all') return all.slice(0, 6);
    return all.filter((o) => o.status === orderFilter).slice(0, 6);
  }, [stats, orderFilter]);

  const alertCount =
    (overview?.pending_orders ?? 0) +
    lowStock.length +
    pendingLeaves.length +
    inboxCount;

  const updatedLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      }).format(lastUpdated),
    [lastUpdated],
  );

  return (
    <div className="min-w-0 space-y-3 sm:space-y-6">
      <Seo title="Admin Analytics" path="/manage/admin" />

      {/* Live Status & Control Toolbar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <ScrollStrip fadeFrom="ink-50" className="min-w-0 flex-1" contentClassName="gap-2 pb-0.5">
          <Link
            to="/manage/admin/orders"
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
              (overview?.pending_orders ?? 0) > 0
                ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
            )}
          >
            <span
              className={cn(
                'size-2 rounded-full',
                (overview?.pending_orders ?? 0) > 0 ? 'animate-pulse bg-amber-500' : 'bg-ink-300',
              )}
              aria-hidden
            />
            {overview?.pending_orders ?? 0} Pending Orders
          </Link>

          <Link
            to="/manage/workforce/inventory"
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
              lowStock.length > 0
                ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                : 'border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
            )}
          >
            <AlertTriangle className="size-3.5" aria-hidden />
            {lowStock.length} Low Stock
          </Link>

          <Link
            to="/manage/workforce/team"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-brand-green/20 bg-leaf-50 px-3 text-xs font-semibold text-brand-green-dark hover:bg-leaf-100"
          >
            <Users className="size-3.5" aria-hidden />
            {overview?.active_employees ?? 0} Active Staff
          </Link>

          {pendingLeaves.length > 0 && (
            <Link
              to="/manage/workforce/team"
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Clock className="size-3.5" aria-hidden />
              {pendingLeaves.length} Leave Request{pendingLeaves.length === 1 ? '' : 's'}
            </Link>
          )}
        </ScrollStrip>

        <div className="flex items-center gap-2 sm:justify-end">
          <div className="grid flex-1 grid-cols-4 rounded-full border border-ink-200 bg-white p-0.5 shadow-xs sm:inline-flex sm:flex-none">
            {RANGE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={cn(
                  'h-8 rounded-full px-2.5 text-xs font-semibold transition-colors sm:px-3',
                  days === d ? 'bg-brand-green-dark text-white' : 'text-ink-600 hover:bg-ink-50',
                )}
              >
                {d}D
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isFetching}
            title={`Last updated ${updatedLabel}`}
            aria-label="Refresh dashboard data"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 text-xs font-semibold text-ink-700 shadow-xs transition-colors hover:bg-ink-50 disabled:opacity-60"
          >
            <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin text-brand-green-dark')} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
            <span className="text-[10px] font-normal tabular-nums text-ink-400 sm:text-[11px]">{updatedLabel}</span>
          </button>
        </div>
      </div>

      {/* 4-Card KPI Bento Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
        {loadingOverview && loadingStats ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className={cn('h-28 rounded-2xl sm:h-32 sm:rounded-3xl', (i === 0 || i === 3) && 'col-span-2 sm:col-span-1')} />
          ))
        ) : (
          <>
            {/* Hero KPI */}
            <motion.div
              {...cardMotion(0)}
              className="relative col-span-2 min-w-0 overflow-hidden rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-3.5 text-white shadow-soft sm:col-span-1 sm:rounded-3xl sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/75">Today&apos;s Sales</p>
                  <p className="mt-1 truncate font-display text-2xl font-bold tracking-tight tabular-nums sm:mt-1.5 sm:text-3xl">
                    {formatPrice(overview?.today.sales ?? 0)}
                  </p>
                </div>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
                  <TrendingUp className="size-4" aria-hidden />
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-xs text-white/85">
                  {overview?.today.orders ?? 0} orders · {overview?.today.customers ?? 0} guest{(overview?.today.customers ?? 0) === 1 ? '' : 's'}
                </p>
                <MiniSparkline points={sparkPoints} className="h-8 w-24 shrink-0 sm:h-7 sm:w-20" />
              </div>
            </motion.div>

            {/* Period Revenue */}
            <motion.div
              {...cardMotion(0.05)}
              className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
                  Last {days} Days
                </span>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-8">
                  <BarChart3 className="size-3.5 sm:size-4" aria-hidden />
                </span>
              </div>
              <p className="mt-1.5 truncate font-display text-xl font-bold tabular-nums text-brand-black sm:text-2xl lg:text-3xl">
                {formatPrice(sales?.totalRevenue ?? 0)}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-ink-500 sm:mt-2 sm:text-xs">
                {sales?.totalOrders ?? 0} ord · Avg {formatPrice(sales?.averageOrderValue ?? 0)}
              </p>
            </motion.div>

            {/* This Month */}
            <motion.div
              {...cardMotion(0.1)}
              className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
                  This Month
                </span>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-8">
                  <ShoppingBag className="size-3.5 sm:size-4" aria-hidden />
                </span>
              </div>
              <p className="mt-1.5 truncate font-display text-xl font-bold tabular-nums text-brand-black sm:text-2xl lg:text-3xl">
                {formatPrice(overview?.this_month.sales ?? 0)}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-ink-500 sm:mt-2 sm:text-xs">
                {overview?.this_month.orders ?? 0} ord · Total {formatPrice(stats?.stats.totalRevenue ?? 0)}
              </p>
            </motion.div>

            {/* Store Footprint (3-col inline summary on mobile, standard card on sm+) */}
            <motion.div
              {...cardMotion(0.15)}
              className="col-span-2 min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft transition-shadow hover:shadow-lift sm:col-span-1 sm:rounded-3xl sm:p-5"
            >
              <div className="grid grid-cols-3 divide-x divide-ink-100 sm:hidden">
                <div className="pr-2 text-center">
                  <p className="font-display text-xl font-bold tabular-nums text-brand-black">
                    {stats?.stats.totalUsers ?? sales?.totalCustomers ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">Users</p>
                </div>
                <div className="px-2 text-center">
                  <p className="font-display text-xl font-bold tabular-nums text-brand-black">
                    {stats?.stats.totalProducts ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">Products</p>
                </div>
                <div className="pl-2 text-center">
                  <p className="font-display text-xl font-bold tabular-nums text-brand-green-dark">
                    {overview?.active_employees ?? 0}
                  </p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-500">Staff</p>
                </div>
              </div>

              <div className="hidden sm:block">
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-500">
                    Registered Users
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                    <Users className="size-4" aria-hidden />
                  </span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-brand-black lg:text-3xl">
                  {stats?.stats.totalUsers ?? sales?.totalCustomers ?? 0}
                </p>
                <p className="mt-2 truncate text-xs text-ink-500">
                  {stats?.stats.totalProducts ?? 0} menu items · {overview?.active_employees ?? 0} staff
                </p>
              </div>
            </motion.div>
          </>
        )}
      </div>

      {/* Arbiter Pass VIP Performance */}
      {sales?.vip_analytics && (
        <motion.section
          {...cardMotion(0.16)}
          className="overflow-hidden rounded-2xl border border-[#d9b15e]/35 bg-linear-to-br from-[#0f1c14] via-[#141f18] to-[#141914] p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[#d9b15e]/40 bg-[#d9b15e]/15 text-[#f3d88e]">
                <Crown className="size-4" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-sm font-bold text-[#f3d88e] sm:text-base">
                  Arbiter Pass VIP Performance
                </h2>
                <p className="text-[11px] text-white/65">Last {days} days · Settled VIP transactions</p>
              </div>
            </div>
            <Link
              to="/manage/admin/arbiter-pass"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#d9b15e]/40 bg-white/5 px-3 text-xs font-semibold text-[#f3d88e] transition-colors hover:bg-[#d9b15e]/20"
            >
              Manage VIPs <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Active VIPs</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-[#f3d88e] sm:text-2xl">
                {sales.vip_analytics.active_vips}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">VIP Orders ({days}D)</p>
              <p className="mt-1 font-display text-xl font-bold tabular-nums text-white sm:text-2xl">
                {sales.vip_analytics.vip_orders}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">VIP Revenue</p>
              <p className="mt-1 truncate font-display text-lg font-bold tabular-nums text-white sm:text-2xl">
                {formatPrice(sales.vip_analytics.vip_revenue)}
              </p>
              <p className="text-[10px] font-semibold text-[#f3d88e]/90 tabular-nums">
                {sales.vip_analytics.vip_revenue_share}% of sales
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/60">VIP Discounts</p>
              <p className="mt-1 truncate font-display text-lg font-bold tabular-nums text-emerald-300 sm:text-2xl">
                {formatPrice(sales.vip_analytics.vip_discounts_granted)}
              </p>
            </div>
          </div>
        </motion.section>
      )}

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Revenue & Orders Trend */}
        <motion.section
          {...cardMotion(0.18)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-8"
        >
          <div className="mb-3 flex flex-col gap-2.5 sm:mb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">
                {metric === 'revenue' ? 'Revenue Trend' : 'Orders Trend'}
              </h2>
              <p className="text-[11px] text-ink-500 sm:text-xs">Paid orders over the last {days} days</p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
                {(['revenue', 'orders'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMetric(m)}
                    className={cn(
                      'h-7 rounded-full px-3 capitalize transition-colors sm:h-8',
                      metric === m ? 'bg-white text-brand-green-dark shadow-xs' : 'text-ink-500 hover:text-brand-black',
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
                {(['area', 'bar'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChartMode(m)}
                    className={cn(
                      'h-7 rounded-full px-3 capitalize transition-colors sm:h-8',
                      chartMode === m ? 'bg-white text-brand-black shadow-xs' : 'text-ink-500 hover:text-brand-black',
                    )}
                  >
                    {m === 'area' ? 'Area' : 'Bars'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingSales ? (
            <Skeleton className="h-56 rounded-2xl sm:h-64" />
          ) : (
            <RevenueTrendChart days={days} daily={daily} metric={metric} mode={chartMode} />
          )}

          {/* Period Summary Strip */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-ink-100 pt-3.5 sm:grid-cols-4 sm:gap-3 sm:pt-4">
            {[
              { label: 'Peak Day', value: periodStats.peakVal > 0 ? formatPrice(periodStats.peakVal) : '—', sub: periodStats.peakLabel },
              { label: 'Daily Average', value: formatPrice(periodStats.dailyAvg), sub: `over ${days}d` },
              { label: 'Period Orders', value: String(sales?.totalOrders ?? 0), sub: 'total placed' },
              { label: 'Avg Ticket', value: formatPrice(sales?.averageOrderValue ?? 0), sub: 'per order' },
            ].map((item) => (
              <div key={item.label} className="min-w-0 rounded-xl bg-ink-50 px-3 py-2">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500">{item.label}</p>
                <p className="mt-0.5 truncate font-display text-sm font-bold tabular-nums text-brand-black sm:text-lg">{item.value}</p>
                <p className="truncate text-[10px] text-ink-400">{item.sub}</p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* Breakdown Donut */}
        <motion.section
          {...cardMotion(0.22)}
          className="flex min-w-0 flex-col rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-4"
        >
          <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">Mix Breakdown</h2>
          </div>

          <div className="mb-4 grid grid-cols-3 rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
            {(
              [
                ['order_type', 'Channel'],
                ['payment', 'Payment'],
                ['status', 'Status'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBreakdownTab(k)}
                className={cn(
                  'h-8 rounded-full transition-colors',
                  breakdownTab === k ? 'bg-white text-brand-green-dark shadow-xs' : 'text-ink-500 hover:text-brand-black',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {loadingSales ? (
            <Skeleton className="h-56 rounded-2xl sm:h-64" />
          ) : (
            <InteractiveDonutChart
              items={donutItems}
              emptyText={`No ${breakdownTab === 'status' ? 'order' : 'paid order'} data for this period yet.`}
            />
          )}
        </motion.section>
      </div>

      {/* Top Performers & Recent Orders */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* Top Products / Categories */}
        <motion.section
          {...cardMotion(0.25)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-5"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">Top Performers</h2>
            <div className="inline-flex rounded-full border border-ink-200 bg-ink-50 p-0.5 text-[11px] font-semibold">
              {(
                [
                  ['products', 'Products'],
                  ['categories', 'Categories'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setPerformerTab(k)}
                  className={cn(
                    'h-7 rounded-full px-3 transition-colors sm:h-8',
                    performerTab === k ? 'bg-white text-brand-green-dark shadow-xs' : 'text-ink-500 hover:text-brand-black',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {performerTab === 'products' ? (
            topProducts.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-6 text-center text-xs text-ink-500 sm:py-10 sm:text-sm">
                No product sales recorded in the last {days} days.
              </p>
            ) : (
              <div className="space-y-3">
                {topProducts.map((p, idx) => {
                  const rev = Number(p.revenue ?? p.total_revenue ?? 0);
                  const qty = Number(p.total_sold ?? p.quantity ?? p.total_quantity ?? 0);
                  const pct = Math.max(6, Math.round((rev / maxProductRev) * 100));
                  return (
                    <div key={`${p.name}-${idx}`} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-[10px] font-bold text-brand-green-dark">
                            {idx + 1}
                          </span>
                          <span className="truncate font-semibold text-brand-black">{p.name}</span>
                          {p.category && (
                            <span className="hidden truncate text-[10px] text-ink-400 sm:inline">
                              {p.category}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-bold text-brand-green-dark">{formatPrice(rev)}</span>
                      </div>
                      <div className="flex items-center gap-2 pl-7">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.45, delay: idx * 0.04 }}
                            className="h-full rounded-full bg-brand-green-dark"
                          />
                        </div>
                        <span className="w-14 shrink-0 text-right text-[10px] font-medium text-ink-500">
                          {qty} sold
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : topCategories.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-6 text-center text-xs text-ink-500 sm:py-10 sm:text-sm">
              No category revenue recorded in the last {days} days.
            </p>
          ) : (
            <div className="space-y-3">
              {topCategories.map((c, idx) => {
                const rev = Number(c.revenue ?? 0);
                const pct = Math.max(6, Math.round((rev / maxCatRev) * 100));
                return (
                  <div key={`${c.name}-${idx}`} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-[10px] font-bold text-brand-green-dark">
                          {idx + 1}
                        </span>
                        <span className="truncate font-semibold text-brand-black">{c.name}</span>
                      </div>
                      <span className="shrink-0 font-bold text-brand-green-dark">{formatPrice(rev)}</span>
                    </div>
                    <div className="flex items-center gap-2 pl-7">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.45, delay: idx * 0.04 }}
                          className="h-full rounded-full bg-brand-green"
                        />
                      </div>
                      <span className="w-16 shrink-0 text-right text-[10px] font-medium text-ink-500">
                        {Number(c.percentage ?? 0).toFixed(0)}% · {c.order_count} ord
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </motion.section>

        {/* Recent Orders Feed */}
        <motion.section
          {...cardMotion(0.28)}
          className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-7"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-xl">Recent Orders</h2>
            <Link
              to="/manage/admin/orders"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-green-dark hover:underline"
            >
              Manage Orders <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          <ScrollStrip fadeFrom="white" className="mb-3 sm:mb-4" contentClassName="pb-1">
            {ORDER_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOrderFilter(f)}
                className={cn(
                  'min-h-8 shrink-0 rounded-full px-3 text-[11px] font-semibold capitalize transition-colors',
                  orderFilter === f
                    ? 'bg-brand-black text-white'
                    : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                {f}
              </button>
            ))}
          </ScrollStrip>

          {loadingStats ? (
            <Skeleton className="h-56 rounded-2xl" />
          ) : recentOrders.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-6 text-center text-xs text-ink-500 sm:py-10 sm:text-sm">
              {orderFilter === 'all' ? 'No orders placed yet.' : `No ${orderFilter} orders in the latest feed.`}
            </p>
          ) : (
            <div className="space-y-2">
              {recentOrders.map((order) => (
                <Link
                  key={order.id}
                  to="/manage/admin/orders"
                  className="block min-w-0 overflow-hidden rounded-2xl border border-ink-100 bg-ink-50/50 px-3.5 py-2.5 transition-colors hover:border-brand-green/30 hover:bg-leaf-50/40 sm:px-4 sm:py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-bold text-brand-black sm:text-sm">
                      {order.order_number}
                    </span>
                    <span className="shrink-0 font-display text-sm font-bold tabular-nums text-brand-green-dark sm:text-base">
                      {formatPrice(order.total_amount)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <OrderStatusBadge status={order.status} />
                    <Badge tone="muted" className="px-2 py-0.5 text-[10px] capitalize">
                      {order.order_type}
                    </Badge>
                    <span className="max-w-full truncate text-[11px] text-ink-500">
                      {extractOrderCustomerName(order)} · {formatDate(order.created_at)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </motion.section>
      </div>

      {/* Action Center & Quick Shortcuts */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-brand-black sm:text-lg">Needs Attention</h2>
            {alertCount === 0 && (
              <Badge tone="green" className="gap-1">
                <CheckCircle2 className="size-3.5" aria-hidden /> All clear
              </Badge>
            )}
          </div>

          {alertCount === 0 ? (
            <p className="text-xs text-ink-500 sm:text-sm">
              No pending orders, low-stock items, leave requests, or unread inbox messages right now.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(overview?.pending_orders ?? 0) > 0 && (
                <Link
                  to="/manage/admin/orders"
                  className="flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs transition-colors hover:bg-amber-50 sm:text-sm"
                >
                  <ShoppingBag className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-amber-950">{overview?.pending_orders} pending order{(overview?.pending_orders ?? 0) === 1 ? '' : 's'}</p>
                    <p className="text-[11px] text-amber-800">Review and move them into preparation.</p>
                  </div>
                </Link>
              )}

              {lowStock.length > 0 && (
                <Link
                  to="/manage/workforce/inventory"
                  className="flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border border-red-200 bg-red-50/70 p-3.5 text-xs transition-colors hover:bg-red-50 sm:text-sm"
                >
                  <Package className="mt-0.5 size-4 shrink-0 text-red-700" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-red-950">{lowStock.length} low-stock item{lowStock.length === 1 ? '' : 's'}</p>
                    <p className="truncate text-[11px] text-red-800">
                      {lowStock.slice(0, 2).map((i) => i.name).join(', ')}
                      {lowStock.length > 2 ? ` +${lowStock.length - 2} more` : ''}
                    </p>
                  </div>
                </Link>
              )}

              {pendingLeaves.length > 0 && (
                <Link
                  to="/manage/workforce/team"
                  className="flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border border-ink-200 bg-ink-50 p-3.5 text-xs transition-colors hover:bg-leaf-50 sm:text-sm"
                >
                  <Clock className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-brand-black">{pendingLeaves.length} pending leave request{pendingLeaves.length === 1 ? '' : 's'}</p>
                    <p className="text-[11px] text-ink-500">Approve or reject in Workforce Team.</p>
                  </div>
                </Link>
              )}

              {inboxCount > 0 && (
                <Link
                  to="/manage/admin/inbox"
                  className="flex min-w-0 items-start gap-3 overflow-hidden rounded-2xl border border-ink-200 bg-ink-50 p-3.5 text-xs transition-colors hover:bg-leaf-50 sm:text-sm"
                >
                  <Inbox className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-brand-black">{inboxCount} customer message{inboxCount === 1 ? '' : 's'}</p>
                    <p className="text-[11px] text-ink-500">
                      {contacts.length} contact · {inquiries.length} training/event inquiries
                    </p>
                  </div>
                </Link>
              )}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 lg:col-span-4">
          <h2 className="mb-3 font-display text-base font-bold text-brand-black sm:text-lg">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              { to: '/staff/pos', label: 'POS Terminal', Icon: Coffee },
              { to: '/manage/admin/catalog', label: 'Catalog CRUD', Icon: ClipboardCheck },
              { to: '/manage/workforce/shifts', label: 'Shift Schedule', Icon: CalendarDays },
              { to: '/manage/admin/reports', label: 'Export CSV', Icon: FileSpreadsheet },
            ].map(({ to, label, Icon }) => (
              <Link
                key={to}
                to={to}
                className="flex min-h-[76px] flex-col items-start justify-center gap-2 rounded-2xl border border-ink-100 bg-ink-50/70 p-3 text-xs font-semibold text-brand-black transition-all hover:-translate-y-0.5 hover:border-brand-green/30 hover:bg-leaf-50 hover:text-brand-green-dark"
              >
                <Icon className="size-4 text-brand-green-dark" aria-hidden />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <AdminPalateDemandCard />
    </div>
  );
}
