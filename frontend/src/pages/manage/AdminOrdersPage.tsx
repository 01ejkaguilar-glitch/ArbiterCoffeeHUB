import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Button } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { VipBadge } from '@/components/ui/VipBadge';
import { useAdminOrders } from '@/lib/manageQueries';
import { errorMessage, patchData } from '@/lib/api';
import { formatDistance } from '@/lib/geofence';
import { addressDistanceFromShop, googleMapsDirectionsUrl } from '@/lib/googleMaps';
import { extractComboDetails, formatComboBadgeText } from '@/lib/comboSet';
import { formatModifierChips } from '@/lib/productCustomizations';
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

function getOrderDisplayCustomer(order: { user?: { name?: string | null } | null; notes?: string | null }): string {
  if (order.user?.name) return order.user.name;
  const match = order.notes?.match(/Customer:\s*([^|]+)/);
  if (match?.[1]?.trim()) return match[1].trim();
  return 'Walk-in guest';
}

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [vipOnly, setVipOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const { data: orders = [], isLoading, isFetching, refetch } = useAdminOrders();

  const metrics = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    for (const s of ORDER_STATUSES) counts[s] = 0;
    let activeCount = 0;
    let completedRevenue = 0;
    let vipCount = 0;
    for (const o of orders) {
      counts[o.status] = (counts[o.status] ?? 0) + 1;
      if (['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)) {
        activeCount++;
      }
      if (o.is_vip_order || o.discount_type === 'arbiter_pass') {
        vipCount++;
      }
      if (o.status !== 'cancelled' && (o.status === 'completed' || o.payment_status === 'paid')) {
        completedRevenue += Number(o.total_amount ?? 0);
      }
    }
    return { counts, activeCount, completedRevenue, vipCount };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (vipOnly && !(o.is_vip_order || o.discount_type === 'arbiter_pass')) return false;
      if (!q) return true;
      const orderNum = o.order_number.toLowerCase();
      const customer = (o.user?.name ?? 'walk-in guest').toLowerCase();
      const passNum = (o.arbiter_pass_number ?? '').toLowerCase();
      return orderNum.includes(q) || customer.includes(q) || passNum.includes(q);
    });
  }, [orders, statusFilter, vipOnly, search]);

  const handleOrderStatus = async (orderId: number, status: OrderStatus) => {
    setError(null);
    setUpdatingId(orderId);
    try {
      await patchData(`/admin/orders/${orderId}/status`, { status });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['manage', 'admin'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'barista'] }),
        queryClient.invalidateQueries({ queryKey: ['staff', 'kitchen'] }),
      ]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="min-w-0 space-y-4 sm:space-y-5">
      <Seo title="Orders" path="/manage/admin/orders" />

      {/* Compact KPI Strip */}
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <article className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Total</span>
            <ShoppingBag className="size-4 text-brand-green-dark" aria-hidden />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-brand-black">{orders.length}</p>
        </article>
        <article className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">In Queue</span>
            <Clock className="size-4 text-amber-600" aria-hidden />
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-amber-700">{metrics.activeCount}</p>
        </article>
        <article className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Completed</span>
            <Badge tone="green" className="px-2 py-0.5 text-[10px]">Done</Badge>
          </div>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-brand-green-dark">
            {metrics.counts.completed ?? 0}
          </p>
        </article>
        <article className="rounded-2xl border border-ink-100 bg-linear-to-br from-brand-green-dark to-brand-black p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-white/75">Volume</span>
            <TrendingUp className="size-4 text-leaf-100" aria-hidden />
          </div>
          <p className="mt-1 truncate font-display text-xl font-bold tabular-nums sm:text-2xl">
            {formatPrice(metrics.completedRevenue)}
          </p>
        </article>
      </section>

      {/* Filter & Search Bar */}
      <div className="space-y-2 rounded-2xl border border-ink-100 bg-white p-2.5 shadow-soft sm:space-y-2.5 sm:rounded-3xl sm:p-4">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-ink-400 sm:left-3.5 sm:size-4" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order # or customer..."
              aria-label="Search orders"
              className="h-9 w-full rounded-full border border-ink-200 bg-ink-50/60 pl-9 pr-3 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-green focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-green/20 sm:h-10 sm:pl-10 sm:pr-4 sm:text-sm"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Refresh orders"
            className="size-9 shrink-0 p-0 sm:h-10 sm:w-auto sm:px-4"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>

        <ScrollStrip fadeFrom="white" contentClassName="pb-0.5">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setStatusFilter(opt)}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold capitalize transition-colors',
                statusFilter === opt
                  ? 'bg-brand-green-dark text-white shadow-sm'
                  : 'bg-ink-100 text-ink-700 hover:bg-ink-200/70',
              )}
            >
              <span>{opt}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                  statusFilter === opt ? 'bg-white/20 text-white' : 'bg-white text-ink-600',
                )}
              >
                {metrics.counts[opt] ?? 0}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => setVipOnly((v) => !v)}
            aria-pressed={vipOnly}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors',
              vipOnly
                ? 'border-[#d9b15e] bg-[#141914] text-[#f3d88e] shadow-sm'
                : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100',
            )}
          >
            <Crown className="size-3.5 shrink-0" aria-hidden />
            <span>VIP Orders</span>
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] tabular-nums',
                vipOnly ? 'bg-[#d9b15e]/20 text-[#f3d88e]' : 'bg-white text-amber-800',
              )}
            >
              {metrics.vipCount}
            </span>
          </button>
        </ScrollStrip>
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
        <div className="space-y-2.5">
          {filteredOrders.map((o) => {
            const expanded = expandedId === o.id;
            const items = o.order_items ?? [];
            return (
              <article
                key={o.id}
                className={cn(
                  'overflow-hidden rounded-2xl border bg-white shadow-soft transition-colors',
                  expanded ? 'border-brand-green/40' : 'border-ink-100',
                )}
              >
                <div className="flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : o.id)}
                    className="min-w-0 flex-1 space-y-1.5 text-left"
                    aria-expanded={expanded}
                  >
                    <div className="flex items-center justify-between gap-2 sm:justify-start">
                      <span className="truncate font-display text-base font-bold text-brand-black sm:text-lg">
                        {o.order_number}
                      </span>
                      {(o.is_vip_order || o.discount_type === 'arbiter_pass') && (
                        <VipBadge size="xs" passNumber={o.arbiter_pass_number} />
                      )}
                      <span className="shrink-0 font-display text-sm font-bold tabular-nums text-brand-green-dark sm:hidden">
                        {formatPrice(o.total_amount)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <OrderStatusBadge status={o.status} />
                      <Badge tone="muted" className="capitalize">{o.order_type}</Badge>
                      {o.payment_method && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 text-[11px] font-medium capitalize text-ink-600">
                          <CreditCard className="size-3" aria-hidden /> {o.payment_method}
                        </span>
                      )}
                      {o.payment_status && (
                        <Badge
                          tone={o.payment_status === 'paid' ? 'green' : o.payment_status === 'refunded' ? 'dark' : 'muted'}
                          className="px-2 py-0.5 text-[10px] capitalize"
                        >
                          {o.payment_status}
                        </Badge>
                      )}
                    </div>
                    <p className="truncate text-xs text-ink-500">
                      {getOrderDisplayCustomer(o)} · {formatDate(o.created_at)} · {items.length} item(s)
                      <span className="hidden sm:inline">
                        {' '}· <strong className="tabular-nums text-brand-green-dark">{formatPrice(o.total_amount)}</strong>
                      </span>
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      value={o.status}
                      disabled={updatingId === o.id}
                      onChange={(e) => void handleOrderStatus(o.id, e.target.value as OrderStatus)}
                      aria-label={`Update status for ${o.order_number}`}
                      className="h-9 flex-1 rounded-full border border-ink-200 bg-white px-3.5 text-xs font-semibold capitalize text-ink-800 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400 sm:flex-none"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : o.id)}
                      aria-label={expanded ? 'Collapse order details' : 'Expand order details'}
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-ink-200 text-ink-600 hover:bg-ink-50"
                    >
                      {expanded ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-ink-100 bg-ink-50/70 px-4 py-3 text-xs">
                    {items.length > 0 ? (
                      <ul className="divide-y divide-ink-200/70">
                        {items.map((item) => (
                          <li key={item.id} className="flex items-start justify-between gap-2 py-1.5">
                            <span className="text-ink-800">
                              <strong>{item.quantity}×</strong> {item.product?.name ?? `Item #${item.product_id}`}
                              {(() => {
                                const chips = formatModifierChips(item.customizations);
                                return chips.length > 0 ? (
                                  <span className="ml-1.5 inline-flex items-center rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700">
                                    {chips.join(' · ')}
                                  </span>
                                ) : null;
                              })()}
                              {(() => {
                                const combo = extractComboDetails(item.customizations);
                                return combo ? (
                                  <span className="ml-1.5 inline-flex items-center rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-semibold text-brand-green-dark ring-1 ring-brand-green/20">
                                    Combo: {formatComboBadgeText(combo)}
                                  </span>
                                ) : null;
                              })()}
                              {item.special_instructions && (
                                <span className="ml-1 text-ink-500">({item.special_instructions})</span>
                              )}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-brand-black">
                              {formatPrice(Number(item.unit_price) * item.quantity)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-ink-500">No line items loaded for this order.</p>
                    )}
                    {o.order_type === 'delivery' && o.delivery_address && (
                      <div className="mt-2.5 flex flex-wrap items-start justify-between gap-2.5 rounded-xl border border-brand-green/20 bg-white px-3 py-2.5">
                        <div className="flex min-w-0 items-start gap-2">
                          <MapPin className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                          <div className="min-w-0">
                            <p className="font-semibold text-brand-black">
                              {o.delivery_address.street}, {o.delivery_address.city}, {o.delivery_address.province}{' '}
                              {o.delivery_address.postal_code}
                            </p>
                            {o.delivery_address.landmark && (
                              <p className="mt-0.5 text-ink-600">
                                <strong>Landmark:</strong> {o.delivery_address.landmark}
                              </p>
                            )}
                            {(() => {
                              const dist = addressDistanceFromShop(o.delivery_address);
                              return dist !== null ? (
                                <p className="mt-0.5 font-medium text-brand-green-dark tabular-nums">
                                  {formatDistance(dist)} from Arbiter Coffee Shop
                                </p>
                              ) : null;
                            })()}
                          </div>
                        </div>
                        {o.delivery_address.latitude != null && o.delivery_address.longitude != null && (
                          <a
                            href={googleMapsDirectionsUrl(
                              o.delivery_address.latitude,
                              o.delivery_address.longitude,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-brand-green-dark px-3 text-[11px] font-semibold text-white transition-colors hover:bg-brand-green"
                          >
                            <Navigation className="size-3.5" aria-hidden />
                            Navigate in Google Maps
                            <ExternalLink className="size-3" aria-hidden />
                          </a>
                        )}
                      </div>
                    )}
                    {o.notes && (
                      <p className="mt-2 rounded-xl bg-white px-3 py-2 text-ink-600">
                        <strong>Notes:</strong> {o.notes}
                      </p>
                    )}
                    {(o.is_vip_order || o.discount_type === 'arbiter_pass') && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d9b15e]/45 bg-[#141914] px-3 py-2 text-white">
                        <div className="flex items-center gap-2">
                          <Crown className="size-3.5 text-[#f3d88e]" aria-hidden />
                          <span className="font-semibold text-[#f3d88e]">Arbiter Pass VIP Order</span>
                          {o.arbiter_pass_number && (
                            <span className="font-mono text-[11px] text-white/75">{o.arbiter_pass_number}</span>
                          )}
                        </div>
                        {o.discount_type === 'arbiter_pass' && Number(o.discount_amount ?? 0) > 0 && (
                          <span className="font-bold text-[#f3d88e] tabular-nums">
                            VIP Discount: -{formatPrice(Number(o.discount_amount))}
                          </span>
                        )}
                      </div>
                    )}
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
