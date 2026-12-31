import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { VipBadge } from '@/components/ui/VipBadge';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { isActiveOrderStatus, useOrders } from '@/lib/customerQueries';
import { errorMessage, postData } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';
import type { Order } from '@/types/api';

const FILTERS = [
  { id: 'all', label: 'All Orders' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
] as const;

export default function OrdersPage() {
  const { data: orders = [], isLoading, isFetching, refetch } = useOrders();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [search, setSearch] = useState('');
  const [reorderingId, setReorderingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const stats = useMemo(() => {
    const active = orders.filter((o) => isActiveOrderStatus(o.status)).length;
    const completed = orders.filter((o) => o.status === 'completed').length;
    const cancelled = orders.filter((o) => o.status === 'cancelled' || o.status === 'cancellation_requested').length;
    const spent = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    return { total: orders.length, active, completed, cancelled, spent };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchTab =
        filter === 'all'
          ? true
          : filter === 'active'
            ? isActiveOrderStatus(o.status)
            : filter === 'completed'
              ? o.status === 'completed'
              : o.status === 'cancelled' || o.status === 'cancellation_requested';
      if (!matchTab) return false;
      if (!q) return true;
      const inItems = (o.order_items ?? []).some((i) => (i.product?.name ?? '').toLowerCase().includes(q));
      return o.order_number.toLowerCase().includes(q) || o.order_type.toLowerCase().includes(q) || inItems;
    });
  }, [orders, filter, search]);

  const handleReorder = async (orderId: number) => {
    setError(null);
    setReorderingId(orderId);
    try {
      const res = await postData<Order>(`/orders/${orderId}/reorder`, {});
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      navigate(`/orders/${res.data.id}?placed=1`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <>
      <Seo title="My Orders" description="Track active orders and view your order history at Arbiter Coffee Shop." path="/orders" />
      <PageHero eyebrow="Order History" title="My Orders" description="Track live preparation status or reorder your favorites in one tap." />

      <section className="section">
        <div className="container-page max-w-4xl space-y-3.5 sm:space-y-5">
          {/* Compact KPI Strip */}
          {!isLoading && orders.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Total', value: stats.total, Icon: ShoppingBag, tone: 'bg-white text-brand-black' },
                { label: 'Active', value: stats.active, Icon: Clock, tone: stats.active > 0 ? 'bg-leaf-50 text-brand-green-dark border-brand-green/25' : 'bg-white text-brand-black' },
                { label: 'Completed', value: stats.completed, Icon: CheckCircle2, tone: 'bg-white text-brand-black' },
                { label: 'Total Spent', value: formatPrice(stats.spent), Icon: Wallet, tone: 'bg-white text-brand-green-dark' },
              ].map(({ label, value, Icon, tone }) => (
                <div key={label} className={cn('rounded-2xl border border-ink-100 p-3.5 shadow-soft sm:p-4', tone)}>
                  <div className="flex items-center justify-between gap-2 text-ink-500">
                    <span className="text-[11px] font-semibold uppercase tracking-wider">{label}</span>
                    <Icon className="size-3.5 text-brand-green-dark" aria-hidden />
                  </div>
                  <p className="mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Search + Refresh */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order # or drink name..."
                className="h-9 w-full rounded-full border border-ink-200 bg-white pr-9 pl-9 text-xs text-brand-black placeholder:text-ink-400 focus:border-brand-green-dark focus:outline-none sm:h-11 sm:pl-10 sm:text-sm"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-ink-400 hover:text-brand-black sm:right-3"
                >
                  <X className="size-3.5 sm:size-4" />
                </button>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              aria-label="Refresh orders"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="size-9 shrink-0 p-0 sm:h-11 sm:w-auto sm:px-4"
            >
              <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} aria-hidden />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>

          {/* Filter Pills with Counts */}
          <ScrollStrip fadeFrom="ink-50" role="tablist" aria-label="Filter orders" contentClassName="gap-2 pb-1">
            {FILTERS.map((f) => {
              const count =
                f.id === 'all'
                  ? stats.total
                  : f.id === 'active'
                    ? stats.active
                    : f.id === 'completed'
                      ? stats.completed
                      : stats.cancelled;
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold transition-colors sm:text-sm',
                    active
                      ? 'border-brand-green-dark bg-brand-green-dark text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
                  )}
                >
                  <span>{f.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      active ? 'bg-white/20 text-white' : 'bg-ink-100 text-ink-600',
                    )}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </ScrollStrip>

          {error && (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="space-y-3.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-3xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Receipt className="size-7" />}
              title={orders.length === 0 ? 'No orders here yet' : 'No matching orders'}
              description={
                orders.length === 0
                  ? 'Ready for your next coffee? Explore our menu and place your first order.'
                  : 'Try adjusting your search or status filter.'
              }
              action={
                orders.length === 0 ? (
                  <ButtonLink to="/menu">Explore Menu</ButtonLink>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch('');
                      setFilter('all');
                    }}
                  >
                    Reset Filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="space-y-3.5">
              {filtered.map((order) => {
                const isActive = isActiveOrderStatus(order.status);
                const itemCount = order.order_items?.length ?? 0;
                const isVip = Boolean(order.is_vip_order || order.discount_type === 'arbiter_pass');
                const vipSavings =
                  order.discount_type === 'arbiter_pass' ? Number(order.discount_amount ?? 0) : 0;
                return (
                  <article
                    key={order.id}
                    className={cn(
                      'rounded-2xl border bg-white p-3.5 shadow-soft transition-shadow hover:shadow-lift sm:rounded-3xl sm:p-6',
                      isActive ? 'border-brand-green/35 ring-1 ring-brand-green/10' : isVip ? 'border-[#d9b15e]/40' : 'border-ink-100',
                    )}
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={`/orders/${order.id}`}
                            className="font-display text-lg font-bold text-brand-black hover:text-brand-green-dark sm:text-xl"
                          >
                            {order.order_number}
                          </Link>
                          <OrderStatusBadge status={order.status} />
                          <Badge tone="muted" className="capitalize">
                            {order.order_type}
                          </Badge>
                          {isVip && <VipBadge size="xs" />}
                          {vipSavings > 0 && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200 tabular-nums">
                              -{formatPrice(vipSavings)} VIP
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-ink-500 sm:text-sm">
                          {formatDate(order.created_at)} · {itemCount} {itemCount === 1 ? 'item' : 'items'}
                        </p>

                        {order.order_items && order.order_items.length > 0 && (
                          <p className="line-clamp-2 text-xs text-ink-700 sm:text-sm">
                            {order.order_items.map((i) => `${i.quantity}× ${i.product?.name ?? 'Item'}`).join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-3 border-t border-ink-100 pt-3 sm:shrink-0 sm:items-end sm:border-t-0 sm:pt-0">
                        <span className="font-display text-xl font-bold text-brand-green-dark tabular-nums">
                          {formatPrice(order.total_amount)}
                        </span>
                        <div className="grid grid-cols-2 gap-2 sm:flex">
                          <Button
                            variant="outline"
                            size="sm"
                            loading={reorderingId === order.id}
                            onClick={() => void handleReorder(order.id)}
                          >
                            <RotateCcw className="size-3.5" aria-hidden /> Reorder
                          </Button>
                          <ButtonLink to={`/orders/${order.id}`} size="sm">
                            {isActive ? 'Track' : 'Details'} <ArrowRight className="size-3.5" aria-hidden />
                          </ButtonLink>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
