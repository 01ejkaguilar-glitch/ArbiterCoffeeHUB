import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Cake,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Lock,
  Percent,
  Pin,
  Receipt,
  Smartphone,
  Sparkles,
  Store,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ArbiterPassCard } from '@/components/arbiter-pass/ArbiterPassCard';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useApplyArbiterPass, useMyArbiterPass } from '@/lib/customerQueries';
import { useContactInfo } from '@/lib/queries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { DEFAULT_CONTACT, GCASH_ACCOUNT_NAME } from '@/config/brand';
import { ANNOUNCEMENT_CATEGORY_META } from '@/lib/announcements';
import { assetUrl, errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

type HistoryFilter = 'all' | 'discounts' | 'perks' | 'payments';

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  gcash: 'GCash',
  bank_transfer: 'Bank Transfer',
  waived: 'Waived',
};

const ENTRY_TYPE_LABELS: Record<string, string> = {
  initial: 'Membership Fee',
  renewal: 'Annual Renewal',
  reissue: 'Card Reissue',
  adjustment: 'Adjustment',
};

export default function ArbiterPassPage() {
  const { data, isLoading } = useMyArbiterPass();
  const applyPass = useApplyArbiterPass();
  const { data: contactInfo } = useContactInfo();
  const { data: platformStatus } = usePublicPlatformStatus();
  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;

  const [birthdayInput, setBirthdayInput] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'counter' | 'gcash'>('counter');
  const [gcashReference, setGcashReference] = useState('');
  const [copiedGcash, setCopiedGcash] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const gcashNumber = contactInfo?.gcash_number || contactInfo?.phone || DEFAULT_CONTACT.phone;
  const gcashAccountName = contactInfo?.gcash_account_name || GCASH_ACCOUNT_NAME;

  const history = data?.perks_history;
  const combinedHistory = useMemo(() => {
    if (!history) return [];
    const items: Array<
      | { kind: 'discount'; id: string; date: string; data: (typeof history.discounts)[number] }
      | { kind: 'perk'; id: string; date: string; data: (typeof history.perks)[number] }
      | { kind: 'payment'; id: string; date: string; data: (typeof history.payments)[number] }
    > = [];

    if (historyFilter === 'all' || historyFilter === 'discounts') {
      for (const d of history.discounts) {
        items.push({ kind: 'discount', id: `d-${d.order_id}`, date: d.date ?? '', data: d });
      }
    }
    if (historyFilter === 'all' || historyFilter === 'perks') {
      for (const pk of history.perks) {
        items.push({ kind: 'perk', id: `pk-${pk.id}`, date: pk.redeemed_at, data: pk });
      }
    }
    if (historyFilter === 'all' || historyFilter === 'payments') {
      for (const pm of history.payments) {
        items.push({ kind: 'payment', id: `pm-${pm.id}`, date: pm.paid_at ?? pm.created_at ?? '', data: pm });
      }
    }

    return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [history, historyFilter]);

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-56 rounded-3xl" />
        <Skeleton className="h-40 rounded-3xl" />
      </div>
    );
  }

  const { pass, spend, config, birthday_drink: bday, vip_announcements: vipNews } = data;
  const isActive = Boolean(pass?.is_active);
  const isPending = pass?.status === 'pending';
  const membershipFee = Number(config.membership_fee ?? 300);
  const showHistorySection =
    isActive ||
    Boolean(
      history &&
        (history.discounts.length > 0 || history.perks.length > 0 || history.payments.length > 0),
    );

  const handleCopyGcash = async () => {
    try {
      await navigator.clipboard.writeText(gcashNumber.replace(/\s+/g, ''));
      setCopiedGcash(true);
      setTimeout(() => setCopiedGcash(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted webviews
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await applyPass.mutateAsync({
        ...(!bday.birthday_set && birthdayInput ? { birthday: birthdayInput } : {}),
        payment_method: paymentChoice,
        ...(paymentChoice === 'gcash' && gcashReference.trim()
          ? { payment_reference: gcashReference.trim() }
          : {}),
      });
      setFeedback({
        tone: 'green',
        text:
          paymentChoice === 'gcash'
            ? 'Application submitted! Our team will verify your GCash membership fee and activate your Arbiter Pass soon.'
            : 'Application submitted! Please settle your membership fee at the counter so our team can activate your Arbiter Pass.',
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <Seo title="Arbiter Pass VIP" path="/account/arbiter-pass" />

      {!vipEnabled && (
        <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 sm:text-sm">
          Arbiter Pass VIP applications and automatic checkout discounts are temporarily paused for maintenance. Your existing membership remains intact.
        </div>
      )}

      {/* Hero / Pass Display */}
      <section className="overflow-hidden rounded-2xl border border-[#d9b15e]/30 bg-linear-to-br from-[#0e1410] via-[#131b15] to-[#0a2315] p-4 text-white shadow-soft sm:rounded-3xl sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.2em] text-[#e6c884] uppercase sm:text-xs">
              <Crown className="size-3.5" aria-hidden /> VIP Membership
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
              Arbiter Pass
            </h2>
            <p className="mt-1 max-w-xl text-xs text-white/75 sm:text-sm">
              Separate from your stamp Loyalty Card — qualify at {formatPrice(spend.threshold)} in completed orders, then activate with a {formatPrice(membershipFee)} annual membership fee for {config.discount_percent}% off every order (POS &amp; Online), a free birth-month drink, and exclusive VIP access.
            </p>
          </div>
          <Badge tone={isActive ? 'green' : isPending ? 'light' : 'dark'} className="shrink-0 capitalize">
            {isActive ? 'Active VIP' : isPending ? 'Pending Verification' : pass?.status ?? (spend.qualified ? 'Qualified' : 'Not Enrolled')}
          </Badge>
        </div>

        {isActive && pass ? (
          <div className="mt-5 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setCardSide((s) => (s === 'front' ? 'back' : 'front'))}
              aria-label={`Flip Arbiter Pass to ${cardSide === 'front' ? 'QR Back' : 'Card Front'}`}
              className="group relative mx-auto w-full max-w-48 cursor-pointer rounded-2xl transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9b15e] active:scale-[0.99] sm:max-w-52"
            >
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rotate-2 rounded-2xl border border-[#d9b15e]/25 bg-[#0a140e]/80"
              />
              <div className="relative">
                <ArbiterPassCard
                  passNumber={pass.pass_number}
                  cardNumber={pass.card_number}
                  memberName={pass.member_name}
                  expiresAt={pass.expires_at}
                  side={cardSide}
                  className="w-full"
                />
              </div>
            </button>

            <div className="mt-3.5 flex flex-col items-center gap-2">
              <div
                className="inline-flex rounded-full border border-white/15 bg-white/5 p-1"
                role="tablist"
                aria-label="Arbiter Pass card side"
              >
                {(
                  [
                    ['front', 'Card Front'],
                    ['back', 'QR Back'],
                  ] as const
                ).map(([side, label]) => (
                  <button
                    key={side}
                    type="button"
                    role="tab"
                    aria-selected={cardSide === side}
                    onClick={() => setCardSide(side)}
                    className={cn(
                      'rounded-full px-3.5 py-1 text-xs font-semibold transition-colors',
                      cardSide === side
                        ? 'bg-[#d9b15e] text-[#0e1410]'
                        : 'text-white/75 hover:text-white',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-center text-[11px] text-white/60">
                Tap card or switch tab · Scan QR at POS
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {/* Spend Progress Bar */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#e6c884] uppercase">
                    Step 1 · Qualification Progress
                  </p>
                  <p className="mt-0.5 text-xl font-bold text-white tabular-nums sm:text-2xl">
                    {formatPrice(spend.total_settled_spend)}{' '}
                    <span className="text-xs font-medium text-white/60">
                      / {formatPrice(spend.threshold)}
                    </span>
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-300 tabular-nums">
                  {spend.progress_percent}%
                </span>
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-linear-to-r from-[#d9b15e] to-emerald-400 transition-all"
                  style={{ width: `${spend.progress_percent}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-white/70">
                {spend.qualified
                  ? `You've qualified! Complete Step 2 below (${formatPrice(membershipFee)} annual membership fee) to activate your VIP pass.`
                  : `Spend ${formatPrice(spend.remaining)} more in completed orders to qualify. Once qualified, a ${formatPrice(membershipFee)} annual membership fee activates your pass.`}
              </p>
            </div>

            {feedback && (
              <p
                role={feedback.tone === 'red' ? 'alert' : 'status'}
                className={
                  feedback.tone === 'green'
                    ? 'rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-100'
                    : 'rounded-xl border border-red-400/30 bg-red-500/15 px-3 py-2 text-xs font-medium text-red-100'
                }
              >
                {feedback.text}
              </p>
            )}

            {isPending ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#d9b15e]/35 bg-[#d9b15e]/10 px-4 py-3 text-xs text-[#f6e3b3]">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="space-y-1">
                  <p className="font-bold">Application under review &amp; fee verification</p>
                  <p className="opacity-90">
                    Submitted {pass?.applied_at ? formatDate(pass.applied_at) : 'recently'} · Membership Fee:{' '}
                    <strong>{formatPrice(pass?.application_fee_amount ?? membershipFee)}</strong> · Method:{' '}
                    <strong>
                      {pass?.application_payment_method === 'gcash' ? 'GCash' : 'Pay at Counter'}
                    </strong>
                    {pass?.application_payment_reference ? (
                      <>
                        {' '}· Ref:{' '}
                        <span className="font-mono font-bold">{pass.application_payment_reference}</span>
                      </>
                    ) : null}
                    .
                  </p>
                  <p className="opacity-80">
                    Once our team confirms your payment, your QR pass and printable card will be activated for {config.validity_months} months.
                  </p>
                </div>
              </div>
            ) : (
              spend.qualified && (
                <form
                  onSubmit={(e) => void handleApply(e)}
                  className="space-y-4 rounded-2xl border border-[#d9b15e]/35 bg-white/5 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold tracking-wider text-[#e6c884] uppercase">
                        Step 2 · Activate with Membership Fee
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-white">
                        {formatPrice(membershipFee)} <span className="text-xs font-normal text-white/65">for {config.validity_months} months</span>
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('counter')}
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors',
                        paymentChoice === 'counter'
                          ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                          : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30',
                      )}
                    >
                      <Store className="mt-0.5 size-4 shrink-0 text-[#e6c884]" aria-hidden />
                      <div>
                        <p className="text-xs font-bold">Pay at Counter</p>
                        <p className="text-[11px] opacity-80">Cash or GCash on your next visit.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentChoice('gcash')}
                      className={cn(
                        'flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors',
                        paymentChoice === 'gcash'
                          ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                          : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30',
                      )}
                    >
                      <Smartphone className="mt-0.5 size-4 shrink-0 text-[#e6c884]" aria-hidden />
                      <div>
                        <p className="text-xs font-bold">Pay via GCash</p>
                        <p className="text-[11px] opacity-80">Submit reference # now for faster approval.</p>
                      </div>
                    </button>
                  </div>

                  {paymentChoice === 'gcash' && (
                    <div className="space-y-3 rounded-xl border border-sky-300/30 bg-sky-950/40 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-bold tracking-wider text-sky-200 uppercase">Send GCash to</p>
                          <p className="font-mono text-base font-bold text-white">{gcashNumber}</p>
                          <p className="text-xs text-sky-100/90">Account Name: {gcashAccountName}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyGcash()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          {copiedGcash ? <Check className="size-3.5 text-emerald-300" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                          {copiedGcash ? 'Copied' : 'Copy No.'}
                        </button>
                      </div>
                      <Field label="GCash Reference No. (optional)" className="text-white">
                        {(p) => (
                          <Input
                            {...p}
                            value={gcashReference}
                            onChange={(e) => setGcashReference(e.target.value)}
                            placeholder="e.g., 1029 3847 5610"
                            className="bg-white text-brand-black"
                          />
                        )}
                      </Field>
                    </div>
                  )}

                  {!bday.birthday_set && (
                    <Field label="Your Birthday (for your free birth-month drink)" className="text-white">
                      {(p) => (
                        <Input
                          {...p}
                          type="date"
                          required
                          value={birthdayInput}
                          onChange={(e) => setBirthdayInput(e.target.value)}
                          className="bg-white text-brand-black"
                        />
                      )}
                    </Field>
                  )}
                  <Button type="submit" loading={applyPass.isPending} className="w-full sm:w-auto">
                    <Crown className="size-4" aria-hidden /> Submit Arbiter Pass Application
                  </Button>
                </form>
              )
            )}
          </div>
        )}
      </section>

      {/* Privileges Grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
              <Percent className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="font-display text-base font-bold text-brand-black">
                {config.discount_percent}% Off Entire Order
              </h3>
              <p className="mt-0.5 text-xs text-ink-500">
                {isActive
                  ? 'Automatically applied at Online Checkout, and on POS when you scan your Arbiter Pass QR.'
                  : 'Unlocks automatically on both Online Checkout and POS once active. Non-stackable with Senior/PWD or promos.'}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Cake className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-brand-black">
                Birthday Complimentary Drink
              </h3>
              <p className="mt-0.5 text-xs text-ink-500">
                {bday.claimed_this_year ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-brand-green-dark">
                    <CheckCircle2 className="size-3.5" aria-hidden /> Claimed this year ({bday.claim_code})
                  </span>
                ) : bday.eligible_now ? (
                  <span className="font-semibold text-amber-700">
                    Happy Birthday! Show your Arbiter Pass QR at the counter this month to redeem.
                  </span>
                ) : bday.birthday_set ? (
                  `Redeemable once a year during your birth month (${bday.birth_month}).`
                ) : (
                  'Add your birthday on your Profile to unlock your birth-month free drink.'
                )}
              </p>
              {isActive && bday.birthday_set && (
                <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-ink-400">
                  <Lock className="size-3" aria-hidden /> Birthday is locked while pass is active
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* My VIP Perks & Savings History */}
      {showHistorySection && history && (
        <section className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-brand-black sm:text-xl">
                My VIP Perks &amp; Savings
              </h3>
              <p className="mt-0.5 text-xs text-ink-500">
                Complete record of discounts earned, perks redeemed, and membership fee receipts.
              </p>
            </div>
            {history.summary.paid_for_itself && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-green/25 bg-leaf-50 px-3 py-1 text-xs font-bold text-brand-green-dark">
                <Sparkles className="size-3.5" aria-hidden />
                Your pass has paid for itself!
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div className="col-span-2 rounded-2xl border border-ink-100 bg-leaf-50/50 p-3 sm:col-span-1">
              <p className="text-[10px] font-bold tracking-wider text-ink-500 uppercase">Total Saved</p>
              <p className="mt-1 font-display text-lg font-bold text-brand-green-dark tabular-nums sm:text-2xl">
                {formatPrice(history.summary.total_saved)}
              </p>
              {history.summary.total_fees_paid > 0 && (
                <p className="text-[10px] text-ink-500 tabular-nums">
                  Fees paid: {formatPrice(history.summary.total_fees_paid)}
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-ink-100 bg-ink-50/50 p-3">
              <p className="text-[10px] font-bold tracking-wider text-ink-500 uppercase">VIP Orders</p>
              <p className="mt-1 font-display text-lg font-bold text-brand-black tabular-nums sm:text-2xl">
                {history.summary.discounted_orders_count}
              </p>
              <p className="text-[10px] text-ink-500">Completed orders</p>
            </div>
            <div className="rounded-2xl border border-ink-100 bg-amber-50/60 p-3">
              <p className="text-[10px] font-bold tracking-wider text-ink-500 uppercase">Perks Claimed</p>
              <p className="mt-1 font-display text-lg font-bold text-amber-800 tabular-nums sm:text-2xl">
                {history.summary.perks_redeemed_count}
              </p>
              <p className="text-[10px] text-ink-500">Birthday &amp; VIP perks</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['discounts', `Order Discounts (${history.discounts.length})`],
                ['perks', `Perks & Birthday (${history.perks.length})`],
                ['payments', `Membership Fees (${history.payments.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setHistoryFilter(id)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  historyFilter === id
                    ? 'bg-brand-green-dark text-white'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {combinedHistory.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-ink-200 px-4 py-6 text-center text-xs text-ink-500">
              No records in this category yet. Use your Arbiter Pass on Online Checkout or scan at POS to start tracking savings!
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-ink-100 rounded-2xl border border-ink-100">
              {combinedHistory.map((item) => {
                if (item.kind === 'discount') {
                  const d = item.data;
                  return (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                          <Receipt className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {d.channel === 'online' ? (
                              <Link
                                to={`/account/orders/${d.order_id}`}
                                className="font-mono font-bold text-brand-black hover:text-brand-green-dark hover:underline"
                              >
                                {d.order_number}
                              </Link>
                            ) : (
                              <span className="font-mono font-bold text-brand-black">{d.order_number}</span>
                            )}
                            <Badge tone={d.channel === 'pos' ? 'dark' : 'green'} className="uppercase">
                              {d.channel}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-ink-500 tabular-nums">
                            {d.date ? formatDate(d.date) : '—'} · Subtotal {formatPrice(d.subtotal)} → Paid {formatPrice(d.total_amount)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-display text-sm font-bold text-brand-green-dark tabular-nums">
                        -{formatPrice(d.discount_amount)} saved
                      </span>
                    </li>
                  );
                }

                if (item.kind === 'perk') {
                  const pk = item.data;
                  return (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                          <Cake className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-brand-black">{pk.title}</p>
                          <p className="mt-0.5 text-[11px] text-ink-500">
                            {formatDate(pk.redeemed_at)}
                            {pk.claim_code ? (
                              <>
                                {' '}· Code{' '}
                                <span className="font-mono font-semibold text-amber-800">{pk.claim_code}</span>
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">Redeemed</Badge>
                    </li>
                  );
                }

                const pm = item.data;
                return (
                  <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-ink-100 text-brand-black">
                        <Banknote className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-black">
                          {ENTRY_TYPE_LABELS[pm.entry_type] ?? pm.entry_type}
                        </p>
                        <p className="mt-0.5 text-[11px] text-ink-500">
                          {pm.paid_at ? formatDate(pm.paid_at) : '—'} ·{' '}
                          {pm.is_legacy ? 'Legacy / Waived' : PAYMENT_METHOD_LABELS[pm.payment_method] ?? pm.payment_method}
                          {pm.reference_number ? ` · Ref: ${pm.reference_number}` : ''}
                          {pm.period_end ? ` · Valid until ${formatDate(pm.period_end)}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-display text-sm font-bold text-brand-black tabular-nums">
                      {pm.is_legacy || pm.payment_method === 'waived' ? 'Waived' : formatPrice(pm.amount)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* VIP-Only Announcements */}
      {isActive && (
        <section className="rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
          <div className="flex items-center gap-2">
            <Sparkles className="size-5 text-[#b88b2e]" aria-hidden />
            <h3 className="font-display text-lg font-bold text-brand-black">
              VIP Exclusive Releases &amp; Invites
            </h3>
          </div>
          {vipNews.length === 0 ? (
            <p className="mt-3 text-xs text-ink-500 sm:text-sm">
              Priority coffee releases, tasting session invites, and members-only promos will appear here.
            </p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {vipNews.map((item) => {
                const imgs = getAnnouncementImages(item)
                  .map((u) => assetUrl(u))
                  .filter((u): u is string => Boolean(u));
                const meta = ANNOUNCEMENT_CATEGORY_META[item.category] ?? ANNOUNCEMENT_CATEGORY_META.update;
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-[#d9b15e]/30 bg-[#fdf9ef]"
                  >
                    {imgs.length > 0 && (
                      <AnnouncementMedia
                        images={imgs}
                        layout={item.layout ?? 'classic'}
                        alt={item.title}
                        compact
                      />
                    )}
                    <div className="p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.is_pinned && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                            Pinned
                          </span>
                        )}
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                            meta.badgeClass,
                          )}
                        >
                          {meta.label}
                        </span>
                        <Badge tone="dark" className="gap-1 border-[#d9b15e]/40 text-[#f3d88e]">
                          <Sparkles className="size-2.5" aria-hidden />
                          VIP Exclusive
                        </Badge>
                        {item.published_at && (
                          <span className="text-[11px] text-ink-500">{formatDate(item.published_at)}</span>
                        )}
                      </div>
                      <h4 className="mt-2 font-display text-base font-bold text-brand-black">{item.title}</h4>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-700 sm:text-sm">
                        {item.content}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
