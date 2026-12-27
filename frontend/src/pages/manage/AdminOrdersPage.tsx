import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Search, ShoppingBag } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useAdminOrders } from '@/lib/manageQueries';
import { errorMessage, patchData } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { OrderStatus } from '@/types/api';

const ORDER_STATUSES: readonly OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'completed',
  'cancelled',
];

const FILTER_OPTIONS: readonly ('all' | OrderStatus)[] = ['all', ...ORDER_STATUSES];

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const { data: orders = [], isLoading } = useAdminOrders();

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const s of ORDER_STATUSES) counts[s] = 0;
    for (const o of orders) {
      counts[o.status] = (counts[o.status] ?? 0) + 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const orderNum = o.order_number.toLowerCase();
      const customer = (o.user?.name ?? 'walk-in guest').toLowerCase();
      return orderNum.includes(q) || customer.includes(q);
    });
  }, [orders, statusFilter, search]);

  const handleOrderStatus = async (orderId: number, status: OrderStatus) => {
    setError(null);
    setUpdatingId(orderId);
    try {
      await patchData(`/admin/orders/${orderId}/status`, { status });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'stats'] }),
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin', 'analytics'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-6">
      <Seo title="Orders" path="/manage/admin/orders" />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setStatusFilter(opt)}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold capitalize transition-colors',
                statusFilter === opt
                  ? 'bg-brand-green-dark text-white'
                  : 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
              )}
            >
              <span>{opt}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  statusFilter === opt ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                )}
              >
                {statusCounts[opt] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer"
            aria-label="Search orders"
            className="h-10 w-full rounded-full border border-ink-200 bg-white pl-10 pr-4 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:outline-none focus:ring-2 focus:ring-brand-green/20"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-ink-200 bg-white p-10 text-center">
          <ShoppingBag className="size-8 text-ink-300" aria-hidden />
          <p className="mt-3 font-display text-base font-bold text-brand-black">No orders found</p>
          <p className="mt-1 text-xs text-ink-500">
            {orders.length === 0
              ? 'Customer and POS orders will appear here once placed.'
              : 'Try clearing your search or selecting a different status filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((o) => (
            <div
              key={o.id}
              className="flex min-w-0 flex-col gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2 sm:justify-start">
                  <span className="truncate font-display text-base font-bold text-brand-black sm:text-lg">
                    {o.order_number}
                  </span>
                  <span className="shrink-0 font-display text-sm font-bold tabular-nums text-brand-green-dark sm:hidden">
                    {formatPrice(o.total_amount)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <OrderStatusBadge status={o.status} />
                  <Badge tone="muted" className="capitalize">{o.order_type}</Badge>
                </div>
                <p className="truncate text-xs text-ink-500">
                  {o.user?.name ?? 'Walk-in guest'} · {formatDate(o.created_at)}{' '}
                  <span className="hidden sm:inline">
                    · <strong className="tabular-nums text-brand-green-dark">{formatPrice(o.total_amount)}</strong>
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2">
                <select
                  value={o.status}
                  disabled={updatingId === o.id}
                  onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}
                  aria-label={`Update status for ${o.order_number}`}
                  className="h-10 w-full rounded-full border border-ink-200 bg-white px-4 text-xs font-semibold capitalize text-ink-800 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 sm:w-auto"
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
