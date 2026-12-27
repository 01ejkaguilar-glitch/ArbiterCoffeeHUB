import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Receipt, RotateCcw } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { OrderStatusBadge } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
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
  const { data: orders = [], isLoading } = useOrders();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [reorderingId, setReorderingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const filtered = useMemo(() => {
    if (filter === 'all') return orders;
    if (filter === 'active') return orders.filter((o) => isActiveOrderStatus(o.status));
    if (filter === 'completed') return orders.filter((o) => o.status === 'completed');
    return orders.filter((o) => o.status === 'cancelled' || o.status === 'cancellation_requested');
  }, [orders, filter]);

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
        <div className="container-page max-w-4xl">
          <div className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Filter orders">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-5 text-sm font-semibold transition-colors',
                  filter === f.id ? 'bg-brand-green-dark text-white' : 'bg-ink-50 text-ink-700 hover:bg-leaf-50',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {isLoading ? (
            <div className="space-y-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-3xl" />)}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Receipt className="size-7" />}
              title="No orders here yet"
              description="Ready for your next coffee? Explore our menu and place your first order."
              action={<ButtonLink to="/menu">Explore Menu</ButtonLink>}
            />
          ) : (
            <div className="space-y-4">
              {filtered.map((order) => (
                <article
                  key={order.id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-ink-100 bg-white p-5 shadow-soft sm:flex-row sm:items-center sm:p-6"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link to={`/orders/${order.id}`} className="font-display text-xl font-bold text-brand-black hover:text-brand-green-dark">
                        {order.order_number}
                      </Link>
                      <OrderStatusBadge status={order.status} />
                      <Badge tone="muted" className="capitalize">{order.order_type}</Badge>
                    </div>
                    <p className="text-sm text-ink-500">
                      {formatDate(order.created_at)} · {order.order_items?.length ?? 0}{' '}
                      {(order.order_items?.length ?? 0) === 1 ? 'item' : 'items'}
                      {order.order_items && order.order_items.length > 0 && (
                        <> — {order.order_items.map((i) => `${i.quantity}× ${i.product?.name ?? 'Item'}`).join(', ')}</>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <span className="text-lg font-bold text-brand-green-dark">{formatPrice(order.total_amount)}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={reorderingId === order.id}
                      onClick={() => void handleReorder(order.id)}
                    >
                      <RotateCcw className="size-3.5" aria-hidden /> Reorder
                    </Button>
                    <ButtonLink to={`/orders/${order.id}`} size="sm">
                      Track <ArrowRight className="size-3.5" aria-hidden />
                    </ButtonLink>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
