import { Link } from 'react-router-dom';
import { ArrowRight, Award, Coffee, Heart, MapPin, Receipt, ShoppingBag } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge, OrderStepper } from '@/components/orders/OrderStatus';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCustomerDashboard } from '@/lib/customerQueries';
import { formatDate, formatPrice } from '@/lib/utils';

export default function AccountDashboardPage() {
  const { data, isLoading } = useCustomerDashboard();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-3xl" />)}
        </div>
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  }

  const stats = data?.statistics ?? { total_orders: 0, completed_orders: 0, active_orders: 0, total_spent: 0 };
  const activeOrder = data?.active_order ?? null;
  const recentOrders = data?.recent_orders ?? [];

  return (
    <div className="space-y-6">
      <Seo title="My Account" path="/account" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total Orders', value: String(stats.total_orders), Icon: Receipt },
          { label: 'Active Orders', value: String(stats.active_orders), Icon: Coffee },
          { label: 'Completed', value: String(stats.completed_orders), Icon: ShoppingBag },
          { label: 'Total Spent', value: formatPrice(stats.total_spent), Icon: Award },
        ].map(({ label, value, Icon }) => (
          <div key={label} className="rounded-3xl border border-ink-100 bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-500">{label}</span>
              <Icon className="size-4 text-brand-green" aria-hidden />
            </div>
            <p className="mt-3 font-display text-3xl font-bold text-brand-black">{value}</p>
          </div>
        ))}
      </div>

      {activeOrder && (
        <div className="rounded-3xl border border-brand-green/30 bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Active Order</p>
              <h2 className="mt-1 font-display text-2xl font-bold">{activeOrder.order_number}</h2>
            </div>
            <div className="flex items-center gap-3">
              <OrderStatusBadge status={activeOrder.status} />
              <ButtonLink to={`/orders/${activeOrder.id}`} size="sm">
                Track Live <ArrowRight className="size-3.5" aria-hidden />
              </ButtonLink>
            </div>
          </div>
          <div className="mt-6">
            <OrderStepper status={activeOrder.status} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/menu" className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft hover:border-brand-green-dark">
          <span className="flex size-10 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark"><Coffee className="size-5" /></span>
          <div><p className="font-semibold">Order Coffee</p><p className="text-xs text-ink-500">Browse menu</p></div>
        </Link>
        <Link to="/account/rewards" className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft hover:border-brand-green-dark">
          <span className="flex size-10 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark"><Award className="size-5" /></span>
          <div><p className="font-semibold">My Rewards</p><p className="text-xs text-ink-500">Redeem points</p></div>
        </Link>
        <Link to="/account/favorites" className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft hover:border-brand-green-dark">
          <span className="flex size-10 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark"><Heart className="size-5" /></span>
          <div><p className="font-semibold">Favorites</p><p className="text-xs text-ink-500">Saved items</p></div>
        </Link>
      </div>

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">Recent Orders</h2>
          <Link to="/orders" className="text-sm font-semibold text-brand-green-dark hover:text-brand-green">
            View all →
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <EmptyState
            icon={<MapPin className="size-6" />}
            title="No orders yet"
            description="Your recent drinks and deliveries will appear here."
            action={<ButtonLink to="/menu" size="sm">Order Now</ButtonLink>}
          />
        ) : (
          <ul className="divide-y divide-ink-100">
            {recentOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div>
                  <Link to={`/orders/${order.id}`} className="font-semibold text-brand-black hover:text-brand-green-dark">
                    {order.order_number}
                  </Link>
                  <p className="text-xs text-ink-500">{formatDate(order.created_at)} · <span className="capitalize">{order.order_type}</span></p>
                </div>
                <div className="flex items-center gap-3">
                  <OrderStatusBadge status={order.status} />
                  <span className="font-semibold text-brand-green-dark">{formatPrice(order.total_amount)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
