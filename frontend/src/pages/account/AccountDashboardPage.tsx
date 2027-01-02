import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Cake,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Crown,
  Gift,
  Heart,
  MapPin,
  QrCode,
  Receipt,
  Save,
  ShoppingBag,
  UserCheck,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { OrderStatusBadge, OrderStepper } from '@/components/orders/OrderStatus';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Field, Input } from '@/components/ui/Field';
import { Badge, EmptyState, Skeleton } from '@/components/ui/primitives';
import {
  isActiveOrderStatus,
  useCustomerDashboard,
  useCustomerProfile,
  useFavorites,
  useMyArbiterPass,
  useRewards,
} from '@/lib/customerQueries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { errorMessage, putData, validationErrors } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

type OrderFilter = 'all' | 'active' | 'completed' | 'cancelled';
const ORDER_FILTERS: readonly OrderFilter[] = ['all', 'active', 'completed', 'cancelled'];

export default function AccountDashboardPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useCustomerDashboard();
  const { data: profile, isLoading: loadingProfile } = useCustomerProfile();
  const { data: rewards } = useRewards();
  const { data: favorites = [] } = useFavorites();
  const { data: arbiterPass } = useMyArbiterPass();
  const { data: platformStatus } = usePublicPlatformStatus();
  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;

  const [dismissedPrompt, setDismissedPrompt] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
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

  const stats = data?.statistics ?? { total_orders: 0, completed_orders: 0, active_orders: 0, total_spent: 0 };
  const activeOrder = data?.active_order ?? null;
  const recentOrders = data?.recent_orders ?? [];

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return recentOrders;
    if (orderFilter === 'active') return recentOrders.filter((o) => isActiveOrderStatus(o.status));
    return recentOrders.filter((o) => o.status === orderFilter);
  }, [recentOrders, orderFilter]);

  if (isLoading) {
    return (
      <div className="min-w-0 space-y-4">
        <Skeleton className="h-36 rounded-2xl sm:rounded-3xl" />
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl sm:h-28 sm:rounded-3xl" />
          ))}
        </div>
        <Skeleton className="h-44 rounded-2xl sm:rounded-3xl" />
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
      setPromptExpanded(false);
    } catch (err) {
      const fields = validationErrors(err);
      setSaveErr(Object.values(fields)[0] ?? errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const card = rewards?.card;
  const maxStamps = card?.max_stamps ?? 10;
  const stampsCount = card?.stamps_count ?? 0;
  const starterMilestone = rewards?.rules?.starter_milestone ?? 5;
  const coffeeMilestone = rewards?.rules?.coffee_milestone ?? 10;
  const unclaimedRewards = rewards?.unclaimed_rewards ?? [];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-5">
      <Seo title="My Account" path="/account" />

      {/* Collapsible Profile Completion Banner */}
      {showProfilePrompt && (
        <section className="min-w-0 rounded-2xl border border-brand-green/25 bg-leaf-50/75 p-3 shadow-soft sm:rounded-3xl sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-green-dark shadow-xs">
                <UserCheck className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-brand-black">
                  {saveMsg ? 'Profile updated' : 'Complete your profile'}
                </p>
                <p className="truncate text-[11px] text-ink-600 sm:text-xs">
                  {saveMsg
                    ? saveMsg
                    : `${missingFields.length} detail${missingFields.length === 1 ? '' : 's'} missing · ${missingFields.join(', ')}`}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {missingFields.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPromptExpanded((v) => !v)}
                  aria-expanded={promptExpanded}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-brand-green-dark px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-green"
                >
                  {promptExpanded ? 'Hide' : 'Complete'}
                  <ChevronDown
                    className={cn('size-3.5 transition-transform', promptExpanded && 'rotate-180')}
                    aria-hidden
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDismissedPrompt(true)}
                aria-label="Dismiss profile completion prompt"
                className="flex size-8 items-center justify-center rounded-full text-ink-500 transition-colors hover:bg-white hover:text-brand-black"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {promptExpanded && (
            <form onSubmit={handleQuickSave} className="mt-3.5 border-t border-brand-green/15 pt-3.5">
              {saveErr && (
                <div role="alert" className="mb-3 rounded-2xl bg-red-50 px-3.5 py-2 text-xs text-red-700 sm:text-sm">
                  {saveErr}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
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

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button type="submit" size="sm" loading={saving}>
                  <Save className="size-3.5" aria-hidden /> Save Details
                </Button>
                <Link to="/account/profile" className="text-xs font-semibold text-brand-green-dark hover:text-brand-green">
                  Full profile settings →
                </Link>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Interactive 10-Stamp Loyalty Card Preview */}
      {card && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="min-w-0 overflow-hidden rounded-2xl bg-linear-to-br from-brand-green-dark via-brand-green-dark to-brand-green p-4 text-white shadow-soft sm:rounded-3xl sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75 sm:text-xs">
                <QrCode className="size-3.5" aria-hidden />
                <span>Digital Loyalty Card</span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold leading-tight tabular-nums sm:text-3xl">
                {stampsCount}
                <span className="text-base font-medium text-white/70"> / {maxStamps} stamps</span>
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-white/70">
                {card.card_number}
                {card.days_remaining !== null ? ` · ${card.days_remaining}d left` : ''}
              </p>
            </div>

            <Link
              to="/account/rewards"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-bold text-brand-green-dark transition-colors hover:bg-leaf-50"
            >
              View Card &amp; QR <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </div>

          {/* 10 Visual Stamp Circles */}
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10 sm:gap-2.5">
            {Array.from({ length: maxStamps }, (_, idx) => {
              const num = idx + 1;
              const earned = num <= stampsCount;
              const isStarter = num === starterMilestone;
              const isCoffee = num === coffeeMilestone;
              return (
                <div
                  key={num}
                  title={
                    isStarter
                      ? `Stamp ${num}: Free Starter`
                      : isCoffee
                        ? `Stamp ${num}: Free Coffee`
                        : `Stamp ${num}`
                  }
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-full border text-xs font-bold transition-all',
                    earned
                      ? 'border-white bg-white text-brand-green-dark shadow-xs'
                      : isStarter || isCoffee
                        ? 'border-amber-300/80 bg-amber-400/20 text-amber-200'
                        : 'border-white/25 bg-white/10 text-white/70',
                  )}
                >
                  {earned ? (
                    <Check className="size-4" strokeWidth={3} aria-hidden />
                  ) : isStarter ? (
                    <Gift className="size-4" aria-hidden />
                  ) : isCoffee ? (
                    <Coffee className="size-4" aria-hidden />
                  ) : (
                    num
                  )}
                </div>
              );
            })}
          </div>

          {unclaimedRewards.length > 0 && (
            <Link
              to="/account/rewards"
              className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-brand-black hover:bg-amber-200"
            >
              <CheckCircle2 className="size-3.5" aria-hidden />
              {unclaimedRewards.length} unclaimed reward{unclaimedRewards.length === 1 ? '' : 's'} ready!
            </Link>
          )}
        </motion.section>
      )}

      {/* Arbiter Pass VIP Overview Card */}
      {vipEnabled && arbiterPass && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04 }}
          className="min-w-0 overflow-hidden rounded-2xl border border-[#d9b15e]/35 bg-linear-to-br from-[#0e1410] via-[#131d16] to-[#0a2315] p-4 text-white shadow-soft sm:rounded-3xl sm:p-5"
        >
          {arbiterPass.pass?.is_active ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e6c884] sm:text-xs">
                      <Crown className="size-3.5" aria-hidden />
                      Arbiter Pass · VIP Member
                    </span>
                    <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 ring-1 ring-emerald-400/35">
                      Active VIP
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono text-sm font-bold text-white sm:text-base">
                    {arbiterPass.pass.card_number || arbiterPass.pass.pass_number}
                  </p>
                  {arbiterPass.pass.card_number && (
                    <p className="truncate font-mono text-[11px] text-white/65">
                      Pass: {arbiterPass.pass.pass_number}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-white/75">
                    {arbiterPass.config.discount_percent}% off all orders (POS &amp; Online)
                    {arbiterPass.pass.expires_at
                      ? ` · Valid until ${formatDate(arbiterPass.pass.expires_at)}`
                      : ''}
                  </p>
                </div>

                <Link
                  to="/account/arbiter-pass"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#d9b15e] px-3.5 text-xs font-bold text-[#0e1410] transition-colors hover:bg-[#e6c884]"
                >
                  Open Pass &amp; QR <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>

              {arbiterPass.birthday_drink.eligible_now &&
                !arbiterPass.birthday_drink.claimed_this_year && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#d9b15e]/45 bg-[#d9b15e]/15 px-3 py-1 text-xs font-semibold text-[#f6e3b3]">
                    <Cake className="size-3.5" aria-hidden />
                    Free birth-month drink ready to claim!
                  </div>
                )}
            </div>
          ) : arbiterPass.pass?.status === 'pending' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e6c884] sm:text-xs">
                    <Crown className="size-3.5" aria-hidden />
                    Arbiter Pass · VIP
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[#d9b15e]/20 px-2 py-0.5 text-[10px] font-semibold text-[#f6e3b3] ring-1 ring-[#d9b15e]/40">
                    Pending Approval
                  </span>
                </div>

                <Link
                  to="/account/arbiter-pass"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-xs font-semibold text-white ring-1 ring-white/20 transition-colors hover:bg-white/20"
                >
                  View Status <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
              <p className="flex items-start gap-2 text-xs text-white/80">
                <Clock className="mt-0.5 size-3.5 shrink-0 text-[#e6c884]" aria-hidden />
                <span>
                  Your VIP application is under review. We&apos;ll notify you once your pass is
                  active.
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#e6c884] sm:text-xs">
                      <Crown className="size-3.5" aria-hidden />
                      Arbiter Pass · VIP Membership
                    </span>
                    <span className="text-xs font-bold text-emerald-300 tabular-nums">
                      {arbiterPass.spend.progress_percent}%
                    </span>
                  </div>
                  <p className="mt-1 text-lg font-bold text-white tabular-nums sm:text-xl">
                    {formatPrice(arbiterPass.spend.total_settled_spend)}{' '}
                    <span className="text-xs font-medium text-white/60">
                      / {formatPrice(arbiterPass.spend.threshold)}
                    </span>
                  </p>
                </div>

                <Link
                  to="/account/arbiter-pass"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#d9b15e] px-3.5 text-xs font-bold text-[#0e1410] transition-colors hover:bg-[#e6c884]"
                >
                  {arbiterPass.spend.qualified ? 'Apply for VIP Pass' : 'View VIP Perks'}
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#d9b15e] to-emerald-400 transition-all"
                  style={{ width: `${arbiterPass.spend.progress_percent}%` }}
                />
              </div>

              <p className="text-xs text-white/75">
                {arbiterPass.spend.qualified
                  ? `You've qualified! Activate your pass (${formatPrice(arbiterPass.config.membership_fee ?? 300)} annual fee) to unlock ${arbiterPass.config.discount_percent}% off every order.`
                  : `${formatPrice(arbiterPass.spend.remaining)} more in completed orders to qualify for the ${formatPrice(arbiterPass.config.membership_fee ?? 300)} Arbiter Pass (${arbiterPass.config.discount_percent}% off every order).`}
              </p>
            </div>
          )}
        </motion.section>
      )}

      {/* Compact 2×2 KPI Bento Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        {[
          { label: 'Total Orders', value: String(stats.total_orders), Icon: Receipt, active: false },
          { label: 'Active Orders', value: String(stats.active_orders), Icon: Coffee, active: stats.active_orders > 0 },
          { label: 'Completed', value: String(stats.completed_orders), Icon: ShoppingBag, active: false },
          { label: 'Total Spent', value: formatPrice(stats.total_spent), Icon: Award, active: false },
        ].map(({ label, value, Icon, active }) => (
          <div
            key={label}
            className={cn(
              'min-w-0 rounded-2xl border p-3 shadow-soft sm:rounded-3xl sm:p-4',
              active ? 'border-brand-green/30 bg-leaf-50/60' : 'border-ink-100 bg-white',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink-500 sm:text-[11px]">
                {label}
              </span>
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-xl',
                  active ? 'bg-brand-green-dark text-white' : 'bg-leaf-50 text-brand-green-dark',
                )}
              >
                <Icon className="size-3.5" aria-hidden />
              </span>
            </div>
            <p className="mt-1.5 truncate font-display text-xl font-bold leading-tight tabular-nums text-brand-black sm:mt-2 sm:text-2xl">
              {value}
            </p>
          </div>
        ))}
      </div>

      {/* Active Order Live Tracker */}
      {activeOrder && (
        <section className="min-w-0 rounded-2xl border border-brand-green/30 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">Active Order</p>
              <h2 className="mt-0.5 truncate font-display text-xl font-bold sm:text-2xl">
                {activeOrder.order_number}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <OrderStatusBadge status={activeOrder.status} />
              <ButtonLink to={`/orders/${activeOrder.id}`} size="sm">
                Track Live <ArrowRight className="size-3.5" aria-hidden />
              </ButtonLink>
            </div>
          </div>
          <div className="mt-5">
            <OrderStepper status={activeOrder.status} />
          </div>
        </section>
      )}

      {/* Compact 3-Column Quick Actions Row */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Link
          to="/menu"
          className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-ink-100 bg-white p-3 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green-dark sm:flex-row sm:p-4 sm:text-left"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10">
            <Coffee className="size-4 sm:size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-brand-black sm:text-sm">Order Coffee</p>
            <p className="hidden truncate text-xs text-ink-500 sm:block">Browse menu</p>
          </div>
        </Link>

        <Link
          to="/account/rewards"
          className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-ink-100 bg-white p-3 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green-dark sm:flex-row sm:p-4 sm:text-left"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10">
            <Award className="size-4 sm:size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-brand-black sm:text-sm">Loyalty Card</p>
            <p className="truncate text-[10px] text-ink-500 tabular-nums sm:text-xs">
              {stampsCount}/{maxStamps} stamps
            </p>
          </div>
        </Link>

        <Link
          to="/account/favorites"
          className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-ink-100 bg-white p-3 text-center shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green-dark sm:flex-row sm:p-4 sm:text-left"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-10">
            <Heart className="size-4 sm:size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-brand-black sm:text-sm">Favorites</p>
            <p className="truncate text-[10px] text-ink-500 tabular-nums sm:text-xs">
              {favorites.length} saved
            </p>
          </div>
        </Link>
      </div>

      {/* Interactive Recent Orders Feed */}
      <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-brand-black sm:text-2xl">Recent Orders</h2>
          <Link to="/orders" className="shrink-0 text-xs font-semibold text-brand-green-dark hover:text-brand-green sm:text-sm">
            View all →
          </Link>
        </div>

        {recentOrders.length > 0 && (
          <ScrollStrip fadeFrom="white" className="mb-3" contentClassName="pb-1">
            {ORDER_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setOrderFilter(f)}
                className={cn(
                  'h-8 shrink-0 rounded-full px-3 text-xs font-semibold capitalize transition-colors',
                  orderFilter === f
                    ? 'bg-brand-black text-white'
                    : 'border border-ink-200 bg-white text-ink-600 hover:bg-ink-50',
                )}
              >
                {f}
              </button>
            ))}
          </ScrollStrip>
        )}

        {recentOrders.length === 0 ? (
          <EmptyState
            icon={<MapPin className="size-6" />}
            title="No orders yet"
            description="Your recent drinks and deliveries will appear here."
            action={<ButtonLink to="/menu" size="sm">Order Now</ButtonLink>}
          />
        ) : filteredOrders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 py-5 text-center text-xs text-ink-500 sm:py-8 sm:text-sm">
            No {orderFilter} orders in your recent feed.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredOrders.map((order) => (
              <Link
                key={order.id}
                to={`/orders/${order.id}`}
                className="block min-w-0 overflow-hidden rounded-2xl border border-ink-100 bg-ink-50/50 px-3.5 py-2.5 transition-colors hover:border-brand-green/35 hover:bg-leaf-50/40 sm:px-4 sm:py-3"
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
                    {formatDate(order.created_at)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
