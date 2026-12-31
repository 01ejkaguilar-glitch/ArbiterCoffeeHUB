import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  ExternalLink,
  MapPin,
  Receipt,
  RotateCcw,
  StickyNote,
  XCircle,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge, OrderStepper } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { VipBadge } from '@/components/ui/VipBadge';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import { isActiveOrderStatus, useOrder } from '@/lib/customerQueries';
import { errorMessage, postData } from '@/lib/api';
import { formatDistance } from '@/lib/geofence';
import { extractComboDetails, formatComboBadgeText } from '@/lib/comboSet';
import { formatModifierChips } from '@/lib/productCustomizations';
import { addressDistanceFromShop, googleMapsPinUrl } from '@/lib/googleMaps';
import { cn, formatDate, formatDateTime, formatPrice } from '@/lib/utils';
import type { Order } from '@/types/api';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const justPlaced = searchParams.get('placed') === '1';
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: order, isLoading, isError } = useOrder(id);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="container-page max-w-4xl space-y-6 pt-28 pb-20 lg:pt-36">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 rounded-3xl" />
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

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(order.order_number);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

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
    setActionError(null);
    setBusy(true);
    try {
      await postData(`/orders/${order.id}/cancel-request`, {});
      setConfirmCancel(false);
      await queryClient.invalidateQueries({ queryKey: ['orders'] });
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="pt-18 pb-18 lg:pt-32 lg:pb-20">
      <Seo title={`Order ${order.order_number}`} path={`/orders/${order.id}`} />
      <div className="container-page max-w-4xl space-y-3.5 sm:space-y-6">
        <Link
          to="/orders"
          className="inline-flex min-h-10 items-center gap-2 rounded-full px-1 text-sm font-semibold text-ink-700 hover:text-brand-green-dark"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to My Orders
        </Link>

        {justPlaced && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-brand-green/30 bg-leaf-50 p-3.5 text-brand-green-dark sm:gap-3 sm:rounded-3xl sm:p-5">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0" aria-hidden />
            <div>
              <h2 className="font-display text-lg font-bold sm:text-xl">Order received!</h2>
              <p className="text-sm text-ink-700">
                We've sent your ticket to the bar. This page refreshes automatically while your order is active.
              </p>
            </div>
          </div>
        )}

        {actionError && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError}
          </div>
        )}

        {/* Order Header + Stepper */}
        <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-8">
          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-start sm:gap-4">
            <div>
              <div className="flex items-center gap-2">
                <p className="eyebrow">Order Status</p>
                {active && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-green-dark">
                    <span className="size-1.5 animate-pulse rounded-full bg-brand-green" aria-hidden /> Live
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold sm:text-3xl">{order.order_number}</h1>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex size-8 items-center justify-center rounded-full border border-ink-200 text-ink-500 transition-colors hover:border-brand-green-dark hover:text-brand-green-dark"
                  aria-label="Copy order number"
                >
                  {copied ? <Check className="size-3.5 text-brand-green-dark" /> : <Copy className="size-3.5" />}
                </button>
              </div>
              <p className="mt-0.5 text-xs text-ink-500 sm:mt-1 sm:text-sm">Placed {formatDate(order.created_at)}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <OrderStatusBadge status={order.status} />
              <Badge tone="muted" className="capitalize">
                {order.order_type}
              </Badge>
              {(order.is_vip_order || order.discount_type === 'arbiter_pass') && (
                <VipBadge size="sm" passNumber={order.arbiter_pass_number} />
              )}
            </div>
          </div>

          <div className="mt-4 sm:mt-8">
            <OrderStepper status={order.status} />
          </div>

          <div className="mt-4 border-t border-ink-100 pt-3.5 sm:mt-8 sm:pt-6">
            {confirmCancel ? (
              <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
                <p className="text-xs font-medium text-red-800 sm:text-sm">
                  Submit a cancellation request for {order.order_number}?
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setConfirmCancel(false)} disabled={busy}>
                    Keep Order
                  </Button>
                  <Button
                    size="sm"
                    loading={busy}
                    onClick={() => void handleCancelRequest()}
                    className="bg-red-600 text-white hover:bg-red-700"
                  >
                    Confirm Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 sm:gap-2.5">
                <Button variant="primary" size="sm" loading={busy} onClick={() => void handleReorder()} className="sm:h-11 sm:px-6 sm:text-sm">
                  <RotateCcw className="size-3.5 sm:size-4" aria-hidden /> Reorder
                </Button>
                {canCancel && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setConfirmCancel(true)}
                    className="border-red-300 text-red-700 hover:bg-red-600 hover:text-white sm:h-11 sm:px-6 sm:text-sm"
                  >
                    <XCircle className="size-3.5 sm:size-4" aria-hidden /> Request Cancellation
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="grid gap-3.5 sm:gap-6 md:grid-cols-12">
          {/* Items Breakdown */}
          <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-6 md:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold sm:text-xl">Items</h2>
              <Badge tone="muted" className="tabular-nums">
                {order.order_items?.length ?? 0} {(order.order_items?.length ?? 0) === 1 ? 'item' : 'items'}
              </Badge>
            </div>
            <ul className="mt-4 divide-y divide-ink-100">
              {(order.order_items ?? []).map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-brand-black">
                      <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-md bg-leaf-50 text-xs font-bold text-brand-green-dark tabular-nums">
                        {item.quantity}
                      </span>
                      {item.product?.name ?? `Item #${item.product_id}`}
                    </p>
                    {(() => {
                      const chips = formatModifierChips(item.customizations);
                      return chips.length > 0 ? (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {chips.map((chip) => (
                            <span
                              key={chip}
                              className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-700"
                            >
                              {chip}
                            </span>
                          ))}
                        </div>
                      ) : null;
                    })()}
                    {(() => {
                      const combo = extractComboDetails(item.customizations);
                      return combo ? (
                        <p className="mt-1 inline-flex items-center rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-semibold text-brand-green-dark ring-1 ring-brand-green/20">
                          Combo Set · {formatComboBadgeText(combo)}
                        </p>
                      ) : null;
                    })()}
                    {item.special_instructions && (
                      <p className="mt-1 text-xs text-ink-500">Note: {item.special_instructions}</p>
                    )}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatPrice(Number(item.unit_price) * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 rounded-2xl bg-ink-50 p-4 text-sm">
              <div className="flex justify-between text-ink-500">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatPrice(order.subtotal)}</dd>
              </div>
              {Number(order.discount_amount ?? 0) > 0 && (
                <div
                  className={cn(
                    'flex items-center justify-between gap-2 font-medium',
                    order.discount_type === 'arbiter_pass' ? 'text-amber-800' : 'text-brand-green-dark',
                  )}
                >
                  <dt className="flex items-center gap-1.5">
                    {order.discount_type === 'arbiter_pass' ? (
                      <>
                        <Crown className="size-3.5 text-amber-600" aria-hidden />
                        <span>Arbiter Pass VIP Discount</span>
                      </>
                    ) : (
                      <span className="capitalize">
                        Discount
                        {order.discount_type === 'senior'
                          ? ' (Senior Citizen)'
                          : order.discount_type === 'pwd'
                            ? ' (PWD)'
                            : order.discount_type
                              ? ` (${order.discount_type.replace('_', ' ')})`
                              : ''}
                      </span>
                    )}
                  </dt>
                  <dd className="tabular-nums">-{formatPrice(Number(order.discount_amount))}</dd>
                </div>
              )}
              <div className="flex justify-between text-ink-500">
                <dt>Delivery Fee</dt>
                <dd className="tabular-nums">
                  {Number(order.delivery_fee) > 0 ? formatPrice(order.delivery_fee) : 'Free'}
                </dd>
              </div>
              <div className="flex justify-between border-t border-ink-200 pt-2.5 text-base font-bold text-brand-black">
                <dt>Total</dt>
                <dd className="text-brand-green-dark tabular-nums">{formatPrice(order.total_amount)}</dd>
              </div>
            </dl>
          </div>

          {/* Fulfillment & Payment */}
          <div className="space-y-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:space-y-4 sm:rounded-3xl sm:p-6 md:col-span-5">
            <h2 className="font-display text-lg font-bold sm:text-xl">Fulfillment & Payment</h2>

            <div className="space-y-2 text-xs sm:space-y-3 sm:text-sm">
              <div className="flex items-start gap-2.5 rounded-xl bg-ink-50 p-3 sm:gap-3 sm:rounded-2xl sm:p-3.5">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Payment</p>
                  <p className="mt-0.5 font-semibold capitalize text-brand-black">
                    {order.payment_method} · {order.payment_status}
                  </p>
                </div>
              </div>

              {order.delivery_address && (
                <div className="flex items-start gap-3 rounded-2xl bg-ink-50 p-3.5">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Delivery Address</p>
                    <p className="mt-0.5 text-ink-700">
                      {order.delivery_address.street}, {order.delivery_address.city},{' '}
                      {order.delivery_address.postal_code} {order.delivery_address.province}
                    </p>
                    {order.delivery_address.landmark && (
                      <p className="mt-1 text-xs text-ink-600">
                        <span className="font-semibold text-ink-700">Landmark:</span> {order.delivery_address.landmark}
                      </p>
                    )}
                    {order.delivery_address.latitude != null && order.delivery_address.longitude != null && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        {(() => {
                          const dist = addressDistanceFromShop(order.delivery_address);
                          return dist !== null ? (
                            <span className="rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-semibold text-brand-green-dark tabular-nums">
                              {formatDistance(dist)} from shop
                            </span>
                          ) : null;
                        })()}
                        <a
                          href={googleMapsPinUrl(order.delivery_address.latitude, order.delivery_address.longitude)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-brand-green-dark hover:underline"
                        >
                          Open Pin in Google Maps <ExternalLink className="size-3" aria-hidden />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {order.scheduled_time && (
                <div className="flex items-start gap-3 rounded-2xl bg-ink-50 p-3.5">
                  <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Scheduled</p>
                    <p className="mt-0.5 font-medium text-brand-black">{formatDateTime(order.scheduled_time)}</p>
                  </div>
                </div>
              )}

              {order.notes && (
                <div className="flex items-start gap-3 rounded-2xl bg-ink-50 p-3.5">
                  <StickyNote className="mt-0.5 size-4 shrink-0 text-brand-green-dark" aria-hidden />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-500">Notes</p>
                    <p className="mt-0.5 text-ink-700">{order.notes}</p>
                  </div>
                </div>
              )}

              {!order.delivery_address && !order.scheduled_time && !order.notes && (
                <p className="px-1 text-sm text-ink-500 capitalize">
                  Standard {order.order_type} preparation at Arbiter Coffee Shop.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
