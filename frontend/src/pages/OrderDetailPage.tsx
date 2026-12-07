import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, MapPin, Receipt, RotateCcw, XCircle } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge, OrderStepper } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { isActiveOrderStatus, useOrder } from '@/lib/customerQueries';
import { errorMessage, postData } from '@/lib/api';
import { formatDate, formatDateTime, formatPrice } from '@/lib/utils';
import type { Order } from '@/types/api';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const justPlaced = searchParams.get('placed') === '1';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: order, isLoading, isError } = useOrder(id);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="container-page max-w-4xl space-y-6 pt-32 pb-20">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="container-page pt-32 pb-20">
        <Seo title="Order Not Found" path={`/orders/${id ?? ''}`} />
        <EmptyState
          icon={<Receipt className="size-7" />}
          title="Order not found"
          description="We couldn't find that order on your account."
          action={<ButtonLink to="/orders">Back to My Orders</ButtonLink>}
        />
      </div>
    );
  }

  const active = isActiveOrderStatus(order.status);
  const canCancel = order.status === 'pending' || order.status === 'confirmed';

  const handleReorder = async () => {
    setActionError(null);
    setBusy(true);
    try {
      const res = await postData<Order>(`/orders/${order.id}/reorder`, {});
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      navigate(`/orders/${res.data.id}?placed=1`);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!window.confirm('Request cancellation for this order?')) return;
    setActionError(null);
    setBusy(true);
    try {
      await postData(`/orders/${order.id}/cancel-request`, {});
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pt-28 pb-20 lg:pt-36">
      <Seo title={`Order ${order.order_number}`} path={`/orders/${order.id}`} />
      <div className="container-page max-w-4xl space-y-6">
        <Link to="/orders" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-700 hover:text-brand-green-dark">
          <ArrowLeft className="size-4" aria-hidden /> Back to My Orders
        </Link>

        {justPlaced && (
          <div className="flex items-start gap-3 rounded-3xl border border-brand-green/30 bg-leaf-50 p-5 text-brand-green-dark">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0" aria-hidden />
            <div>
              <h2 className="font-display text-xl font-bold">Order received!</h2>
              <p className="text-sm text-ink-700">We've sent your ticket to the bar. This page refreshes automatically while your order is active.</p>
            </div>
          </div>
        )}

        {actionError && (
          <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>
        )}

        <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="eyebrow">Order Status {active && '· Live'}</p>
              <h1 className="mt-1 font-display text-3xl font-bold">{order.order_number}</h1>
              <p className="mt-1 text-sm text-ink-500">Placed {formatDate(order.created_at)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <Badge tone="muted" className="capitalize">{order.order_type}</Badge>
              <Badge tone="muted" className="capitalize">{order.payment_method} · {order.payment_status}</Badge>
            </div>
          </div>

          <div className="mt-8">
            <OrderStepper status={order.status} />
          </div>

          <div className="mt-8 flex flex-wrap gap-3 border-t border-ink-100 pt-6">
            <Button variant="primary" size="md" loading={busy} onClick={() => void handleReorder()}>
              <RotateCcw className="size-4" aria-hidden /> Reorder
            </Button>
            {canCancel && (
              <Button variant="outline" size="md" loading={busy} onClick={() => void handleCancelRequest()} className="border-red-300 text-red-700 hover:bg-red-600 hover:text-white">
                <XCircle className="size-4" aria-hidden /> Request Cancellation
              </Button>
            )}
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft md:col-span-7">
            <h2 className="font-display text-xl font-bold">Items</h2>
            <ul className="mt-4 divide-y divide-ink-100">
              {(order.order_items ?? []).map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-brand-black">
                      {item.quantity}× {item.product?.name ?? `Item #${item.product_id}`}
                    </p>
                    {item.special_instructions && (
                      <p className="text-xs text-ink-500">Note: {item.special_instructions}</p>
                    )}
                  </div>
                  <span className="font-semibold">{formatPrice(Number(item.unit_price) * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <div className="flex justify-between text-ink-500">
                <dt>Subtotal</dt>
                <dd>{formatPrice(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-ink-500">
                <dt>Delivery Fee</dt>
                <dd>{Number(order.delivery_fee) > 0 ? formatPrice(order.delivery_fee) : 'Free'}</dd>
              </div>
              <div className="flex justify-between pt-2 text-base font-bold text-brand-black">
                <dt>Total</dt>
                <dd className="text-brand-green-dark">{formatPrice(order.total_amount)}</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-soft md:col-span-5">
            <h2 className="font-display text-xl font-bold">Fulfillment Details</h2>
            {order.delivery_address && (
              <div className="flex gap-2.5 text-sm text-ink-700">
                <MapPin className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                <span>
                  {order.delivery_address.street}, {order.delivery_address.city}, {order.delivery_address.postal_code}{' '}
                  {order.delivery_address.province}
                </span>
              </div>
            )}
            {order.scheduled_time && (
              <p className="text-sm text-ink-700">
                <strong>Scheduled:</strong> {formatDateTime(order.scheduled_time)}
              </p>
            )}
            {order.notes && (
              <p className="text-sm text-ink-700">
                <strong>Notes:</strong> {order.notes}
              </p>
            )}
            {!order.delivery_address && !order.scheduled_time && !order.notes && (
              <p className="text-sm text-ink-500">Standard {order.order_type} preparation.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
