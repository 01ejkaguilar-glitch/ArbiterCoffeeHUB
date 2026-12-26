import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Award, CheckCircle2, Coffee, Heart, MapPin, Receipt, Save, ShoppingBag, UserCheck, X } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge, OrderStepper } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { EmptyState, Skeleton } from '@/components/ui/primitives';
import { useCustomerDashboard, useCustomerProfile } from '@/lib/customerQueries';
import { errorMessage, putData, validationErrors } from '@/lib/api';
import { formatDate, formatPrice } from '@/lib/utils';

export default function AccountDashboardPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useCustomerDashboard();
  const { data: profile, isLoading: loadingProfile } = useCustomerProfile();

  const [dismissedPrompt, setDismissedPrompt] = useState(false);
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setPhone(profile.phone ?? '');
    setBirthday(profile.birthday ? profile.birthday.slice(0, 10) : '');
    setAddress(profile.address ?? '');
  }, [profile]);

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

  const missingFields = profile
    ? [
        !profile.phone?.trim() && 'Mobile number',
        !profile.birthday && 'Birthday',
        !profile.address?.trim() && 'Delivery address',
      ].filter((v): v is string => Boolean(v))
    : [];

  const showProfilePrompt = !loadingProfile && !dismissedPrompt && (missingFields.length > 0 || Boolean(saveMsg));

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveMsg(null);
    setSaveErr(null);
    setSaving(true);
    try {
      await putData('/customer/profile', {
        name: profile?.name ?? '',
        phone: phone.trim() || null,
        birthday: birthday || null,
        address: address.trim() || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['customer', 'profile'] });
      setSaveMsg('Profile details saved!');
    } catch (err) {
      const fields = validationErrors(err);
      setSaveErr(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const stats = data?.statistics ?? { total_orders: 0, completed_orders: 0, active_orders: 0, total_spent: 0 };
  const activeOrder = data?.active_order ?? null;
  const recentOrders = data?.recent_orders ?? [];

  return (
    <div className="space-y-6">
      <Seo title="My Account" path="/account" />

      {showProfilePrompt && (
        <form onSubmit={handleQuickSave} className="relative rounded-3xl border border-brand-green/25 bg-leaf-50/60 p-5 shadow-soft sm:p-6">
          <button
            type="button"
            onClick={() => setDismissedPrompt(true)}
            aria-label="Dismiss profile completion prompt"
            className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-white hover:text-brand-black"
          >
            <X className="size-4" />
          </button>

          <div className="flex items-start gap-3 pr-8">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-brand-green-dark shadow-soft">
              <UserCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-xl font-bold text-brand-black">Complete your profile</h2>
              <p className="mt-0.5 text-sm text-ink-600">
                {missingFields.length > 0
                  ? `Add your ${missingFields.join(', ').toLowerCase()} for faster checkout and birthday rewards.`
                  : 'All set! Your profile details are up to date.'}
              </p>
            </div>
          </div>

          {saveMsg && (
            <div role="status" className="mt-4 flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-medium text-brand-green-dark">
              <CheckCircle2 className="size-4" /> {saveMsg}
            </div>
          )}
          {saveErr && (
            <div role="alert" className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{saveErr}</div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Field label="Mobile Number">
              {(p) => <Input {...p} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0977 278 8903" />}
            </Field>
            <Field label="Birthday">
              {(p) => <Input {...p} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} />}
            </Field>
            <Field label="Delivery Address">
              {(p) => <Input {...p} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Bongabong, Oriental Mindoro" />}
            </Field>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm" loading={saving}>
              <Save className="size-4" aria-hidden /> Save Details
            </Button>
            <Link to="/account/profile" className="text-xs font-semibold text-brand-green-dark hover:text-brand-green">
              Full profile settings →
            </Link>
          </div>
        </form>
      )}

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
