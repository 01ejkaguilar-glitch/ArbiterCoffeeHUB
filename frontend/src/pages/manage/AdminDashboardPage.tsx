import { useState } from 'react';
import { BarChart3, ShoppingBag, TrendingUp, Users } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Skeleton } from '@/components/ui/primitives';
import {
  useAdminAnalyticsDashboard,
  useAdminDashboardStats,
  useCustomerSegments,
  useSalesAnalytics,
} from '@/lib/manageQueries';
import { cn, formatPrice } from '@/lib/utils';

export default function AdminDashboardPage() {
  const [days, setDays] = useState<number>(14);
  const { data: overview, isLoading: loadingOverview } = useAdminAnalyticsDashboard();
  const { data: stats } = useAdminDashboardStats();
  const { data: sales, isLoading: loadingSales } = useSalesAnalytics(days);
  const { data: segments } = useCustomerSegments();

  const daily = sales?.daily_sales ?? [];
  const maxDaily = Math.max(1, ...daily.map((d) => Number(d.sales ?? d.total ?? d.revenue ?? 0)));

  return (
    <div className="space-y-4 sm:space-y-6">
      <Seo title="Admin Analytics" path="/manage/admin" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-xl font-bold sm:text-2xl lg:text-3xl">Sales & Performance Analytics</h1>
        <div className="inline-flex rounded-full border border-ink-200 bg-white p-1">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={cn(
                'h-8 rounded-full px-3 text-xs font-semibold transition-colors sm:h-9 sm:px-4',
                days === d ? 'bg-brand-green-dark text-white' : 'text-ink-700 hover:bg-ink-50',
              )}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {loadingOverview ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl sm:h-28 sm:rounded-3xl" />)
        ) : (
          [
            {
              label: 'Today Sales',
              value: formatPrice(overview?.today.sales ?? 0),
              sub: `${overview?.today.orders ?? 0} orders`,
              Icon: TrendingUp,
            },
            {
              label: 'This Month',
              value: formatPrice(overview?.this_month.sales ?? 0),
              sub: `${overview?.this_month.orders ?? 0} orders`,
              Icon: BarChart3,
            },
            {
              label: 'Total Revenue',
              value: formatPrice(stats?.stats.totalRevenue ?? sales?.totalRevenue ?? 0),
              sub: `${stats?.stats.totalOrders ?? sales?.totalOrders ?? 0} lifetime orders`,
              Icon: ShoppingBag,
            },
            {
              label: 'Registered Users',
              value: String(stats?.stats.totalUsers ?? sales?.totalCustomers ?? 0),
              sub: `${overview?.low_stock_items ?? 0} low stock items`,
              Icon: Users,
            },
          ].map(({ label, value, sub, Icon }) => (
            <div key={label} className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-500 sm:text-xs">{label}</span>
                <Icon className="size-3.5 shrink-0 text-brand-green sm:size-4" aria-hidden />
              </div>
              <p className="mt-1.5 font-display text-xl font-bold text-brand-black sm:mt-2 sm:text-3xl">{value}</p>
              <p className="mt-0.5 text-[11px] text-ink-500 sm:mt-1 sm:text-xs">{sub}</p>
            </div>
          ))
        )}
      </div>

      {/* Daily Sales Chart */}
      <section className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold sm:text-2xl">Daily Sales ({days} days)</h2>
          <span className="text-sm font-semibold text-brand-green-dark">
            Avg Order: {formatPrice(sales?.averageOrderValue ?? 0)}
          </span>
        </div>

        {loadingSales ? (
          <Skeleton className="mt-6 h-48 rounded-2xl" />
        ) : daily.length === 0 ? (
          <p className="py-12 text-center text-sm text-ink-500">No paid orders in this period yet.</p>
        ) : (
          <div className="mt-6 flex h-52 items-end gap-2 overflow-x-auto pb-2">
            {daily.map((d) => {
              const val = Number(d.sales ?? d.total ?? d.revenue ?? 0);
              const pct = Math.max(4, Math.round((val / maxDaily) * 100));
              return (
                <div key={d.date} className="flex min-w-10 flex-1 flex-col items-center gap-2">
                  <span className="text-[10px] font-semibold text-ink-500">{formatPrice(val)}</span>
                  <div className="flex h-36 w-full items-end rounded-xl bg-ink-50 p-1">
                    <div
                      className="w-full rounded-lg bg-brand-green-dark transition-all hover:bg-brand-green"
                      style={{ height: `${pct}%` }}
                      title={`${d.date}: ${formatPrice(val)}`}
                    />
                  </div>
                  <span className="text-[10px] text-ink-500">{d.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Top Products */}
        <section className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold">Top Products</h2>
          <div className="mt-4 space-y-2.5">
            {(sales?.topProducts ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-500">No product sales recorded yet.</p>
            ) : (
              (sales?.topProducts ?? []).slice(0, 6).map((p, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-2xl bg-ink-50 px-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-brand-black">{p.name}</p>
                    <p className="text-xs text-ink-500">{p.total_sold ?? p.quantity ?? p.total_quantity ?? 0} sold</p>
                  </div>
                  <span className="font-bold text-brand-green-dark">{formatPrice(p.revenue ?? p.total_revenue ?? 0)}</span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Order Type & Payment Breakdown */}
        <section className="space-y-6 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <div>
            <h2 className="font-display text-xl font-bold">Order Type Mix</h2>
            <div className="mt-3 space-y-2">
              {(sales?.order_type_breakdown ?? []).map((row) => (
                <div key={row.order_type} className="flex items-center justify-between rounded-xl bg-ink-50 px-4 py-2.5 text-sm">
                  <span className="font-semibold capitalize">{row.order_type}</span>
                  <span>{row.count} orders · <strong className="text-brand-green-dark">{formatPrice(row.total)}</strong></span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-display text-xl font-bold">Payment Methods</h2>
            <div className="mt-3 space-y-2">
              {(sales?.payment_method_breakdown ?? []).map((row) => (
                <div key={row.payment_method} className="flex items-center justify-between rounded-xl bg-ink-50 px-4 py-2.5 text-sm">
                  <span className="font-semibold uppercase">{row.payment_method}</span>
                  <span>{row.count} · <strong className="text-brand-green-dark">{formatPrice(row.total)}</strong></span>
                </div>
              ))}
            </div>
          </div>

          {segments && Object.keys(segments).length > 0 && (
            <div className="border-t border-ink-100 pt-4 text-xs text-ink-500">
              Customer segment analytics loaded and synced.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
