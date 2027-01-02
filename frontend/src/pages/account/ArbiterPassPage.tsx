import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Banknote,
  Cake,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Lock,
  Maximize2,
  Percent,
  Pin,
  QrCode,
  Receipt,
  RotateCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ArbiterPassCard } from '@/components/arbiter-pass/ArbiterPassCard';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useApplyArbiterPass, useGenerateArbiterPassOtp, useMyArbiterPass, useRequestArbiterPassRenewal } from '@/lib/customerQueries';
import { useContactInfo } from '@/lib/queries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { DEFAULT_CONTACT, GCASH_ACCOUNT_NAME } from '@/config/brand';
import { ANNOUNCEMENT_CATEGORY_META } from '@/lib/announcements';
import { assetUrl, errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

type HistoryFilter = 'all' | 'discounts' | 'perks' | 'payments';
type WorkspaceTab = 'activity' | 'monthly_perks' | 'exclusives' | 'benefits';

const PERK_KIND_LABELS: Record<string, string> = {
  voucher: '1× Voucher',
  time_window: 'Time Window',
  order_perk: 'Counter Perk',
  challenge: 'Challenge',
};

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

function getDaysRemaining(iso?: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  return Math.max(0, Math.ceil((target - Date.now()) / (24 * 60 * 60 * 1000)));
}

export default function ArbiterPassPage() {
  const { data, isLoading } = useMyArbiterPass();
  const applyPass = useApplyArbiterPass();
  const requestRenewal = useRequestArbiterPassRenewal();
  const generateOtp = useGenerateArbiterPassOtp();
  const { data: contactInfo } = useContactInfo();
  const { data: platformStatus } = usePublicPlatformStatus();
  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;

  const [birthdayInput, setBirthdayInput] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<'counter' | 'gcash'>('counter');
  const [gcashReference, setGcashReference] = useState('');
  const [renewOpen, setRenewOpen] = useState(false);
  const [renewMethod, setRenewMethod] = useState<'counter' | 'gcash'>('counter');
  const [renewRef, setRenewRef] = useState('');
  const [copiedGcash, setCopiedGcash] = useState(false);
  const [copiedPass, setCopiedPass] = useState(false);
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [counterOtp, setCounterOtp] = useState<{ otp: string; expiresAt: number } | null>(null);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('activity');
  const [tabInitialized, setTabInitialized] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

  const gcashNumber = contactInfo?.gcash_number || contactInfo?.phone || DEFAULT_CONTACT.phone;
  const gcashAccountName = contactInfo?.gcash_account_name || GCASH_ACCOUNT_NAME;

  const history = data?.perks_history;
  const pass = data?.pass ?? null;
  const isActive = Boolean(pass?.is_active);
  const isPending = pass?.status === 'pending';

  const hasAnyHistory = Boolean(
    history &&
      (history.discounts.length > 0 || history.perks.length > 0 || history.payments.length > 0),
  );

  useEffect(() => {
    if (!counterOtp) {
      setOtpSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((counterOtp.expiresAt - Date.now()) / 1000));
      setOtpSecondsLeft(rem);
      if (rem === 0) setCounterOtp(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [counterOtp]);

  const handleGenerateOtp = async () => {
    try {
      const res = await generateOtp.mutateAsync();
      const exp = new Date(res.data.expires_at).getTime();
      setCounterOtp({
        otp: res.data.otp,
        expiresAt: Number.isNaN(exp) ? Date.now() + res.data.ttl_seconds * 1000 : exp,
      });
    } catch {
      // Errors show inline via generateOtp.error
    }
  };

  useEffect(() => {
    if (!data || tabInitialized) return;
    setActiveTab(isActive || hasAnyHistory ? 'activity' : 'benefits');
    setTabInitialized(true);
  }, [data, isActive, hasAnyHistory, tabInitialized]);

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

  const visibleHistory = showAllHistory ? combinedHistory : combinedHistory.slice(0, 6);

  if (isLoading || !data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-52 rounded-2xl sm:rounded-3xl" />
        <Skeleton className="h-36 rounded-2xl sm:rounded-3xl" />
      </div>
    );
  }

  const { spend, config, birthday_drink: bday, vip_announcements: vipNews } = data;
  const monthlyPerks = data.monthly_perks ?? [];
  const hasLiveWindowPerk = monthlyPerks.some(
    (pk) => pk.perk_kind === 'time_window' && pk.is_window_active && !pk.is_claimed,
  );
  const membershipFee = Number(config.membership_fee ?? 300);
  const renewalFee = Number(config.renewal_fee ?? 300);
  const daysRemaining = getDaysRemaining(pass?.expires_at);
  const totalSaved = history?.summary.total_saved ?? 0;
  const totalFeesPaid = history?.summary.total_fees_paid ?? 0;
  const paybackPercent =
    totalFeesPaid > 0 ? Math.min(100, Math.round((totalSaved / totalFeesPaid) * 100)) : 0;

  const copyText = async (value: string, target: 'gcash' | 'pass') => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'gcash') {
        setCopiedGcash(true);
        setTimeout(() => setCopiedGcash(false), 1800);
      } else {
        setCopiedPass(true);
        setTimeout(() => setCopiedPass(false), 1800);
      }
    } catch {
      // Clipboard may be restricted in some webviews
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
            ? 'Application submitted! We’ll verify your GCash payment and activate your pass soon.'
            : 'Application submitted! Settle your membership fee at the counter to activate your pass.',
      });
    } catch (err) {
      setFeedback({ tone: 'red', text: errorMessage(err) });
    }
  };

  const steps = [
    {
      num: 1,
      label: `Reach ${formatPrice(spend.threshold)}`,
      done: spend.qualified || isPending || isActive,
      current: !spend.qualified && !isPending && !isActive,
    },
    {
      num: 2,
      label: `${formatPrice(membershipFee)} Fee`,
      done: isActive,
      current: (spend.qualified && !isActive) || isPending,
    },
    {
      num: 3,
      label: 'Active VIP',
      done: isActive,
      current: false,
    },
  ];

  const workspaceTabs: Array<{ id: WorkspaceTab; label: string; count?: number; liveDot?: boolean }> = [
    { id: 'activity', label: 'Activity & Savings', count: combinedHistory.length || undefined },
    ...(monthlyPerks.length > 0
      ? [{ id: 'monthly_perks' as const, label: 'Monthly Perks', count: monthlyPerks.length, liveDot: hasLiveWindowPerk }]
      : []),
    ...(isActive ? [{ id: 'exclusives' as const, label: 'VIP Exclusives', count: vipNews.length || undefined }] : []),
    { id: 'benefits', label: 'Benefits & Rules' },
  ];

  return (
    <div className="min-w-0 space-y-3 sm:space-y-4">
      <Seo title="Arbiter Pass VIP" path="/account/arbiter-pass" />

      {!vipEnabled && (
        <div
          role="status"
          className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
        >
          Arbiter Pass applications and automatic checkout discounts are temporarily paused for maintenance. Existing memberships remain intact.
        </div>
      )}

      {/* COMPACT INTERACTIVE VIP HERO */}
      <section className="relative overflow-hidden rounded-2xl border border-[#d9b15e]/30 bg-linear-to-br from-[#0d1410] via-[#121c15] to-[#082214] p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-brand-green/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-20 -left-16 size-56 rounded-full bg-[#d9b15e]/15 blur-3xl"
        />

        {isActive && pass ? (
          <div className="relative grid gap-4 lg:grid-cols-12 lg:items-center lg:gap-6">
            {/* Interactive Flip Card */}
            <div className="flex flex-col items-center lg:col-span-5">
              <button
                type="button"
                onClick={() => setCardSide((s) => (s === 'front' ? 'back' : 'front'))}
                aria-label={`Flip Arbiter Pass to ${cardSide === 'front' ? 'QR Back' : 'Card Front'}`}
                className="group relative w-full max-w-42 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d9b15e] sm:max-w-46"
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 rotate-2 rounded-2xl border border-[#d9b15e]/25 bg-[#09120c]/85 transition-transform duration-300 group-hover:translate-x-2 group-hover:rotate-3"
                />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={cardSide}
                    initial={{ opacity: 0.7, scaleX: 0.86 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    exit={{ opacity: 0.7, scaleX: 0.86 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="relative"
                  >
                    <ArbiterPassCard
                      passNumber={pass.pass_number}
                      cardNumber={pass.card_number}
                      memberName={pass.member_name}
                      expiresAt={pass.expires_at}
                      side={cardSide}
                      className="w-full"
                    />
                  </motion.div>
                </AnimatePresence>
              </button>

              {/* Single-row Compact Action Controls */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                <div
                  className="inline-flex rounded-full border border-white/15 bg-white/6 p-0.5"
                  role="tablist"
                  aria-label="Arbiter Pass card side"
                >
                  {(
                    [
                      ['front', 'Front'],
                      ['back', 'QR'],
                    ] as const
                  ).map(([side, label]) => (
                    <button
                      key={side}
                      type="button"
                      role="tab"
                      aria-selected={cardSide === side}
                      onClick={() => setCardSide(side)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors',
                        cardSide === side
                          ? 'bg-[#d9b15e] text-[#0e1410]'
                          : 'text-white/75 hover:text-white',
                      )}
                    >
                      {side === 'back' && <QrCode className="size-3" aria-hidden />}
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/6 px-2.5 text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/15"
                >
                  <Maximize2 className="size-3" aria-hidden /> Full QR
                </button>

                <button
                  type="button"
                  onClick={() => void copyText(pass.pass_number, 'pass')}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-white/15 bg-white/6 px-2.5 text-[11px] font-semibold text-white/90 transition-colors hover:bg-white/15"
                >
                  {copiedPass ? (
                    <Check className="size-3 text-emerald-300" aria-hidden />
                  ) : (
                    <Copy className="size-3" aria-hidden />
                  )}
                  {copiedPass ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Compact Live Membership Dashboard */}
            <div className="min-w-0 space-y-2.5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.18em] text-[#e6c884] uppercase">
                    <Crown className="size-3" aria-hidden /> VIP Membership
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-bold leading-tight text-white sm:text-2xl">
                    Arbiter Pass
                  </h2>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-white/65">
                    {pass.card_number || pass.pass_number}
                    {pass.expires_at ? ` · Exp ${formatDate(pass.expires_at)}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  <Badge tone="green">Active VIP</Badge>
                  {daysRemaining !== null && (
                    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/6 px-2.5 py-0.5 text-[10px] font-semibold text-white/80 tabular-nums">
                      {daysRemaining}d left
                    </span>
                  )}
                </div>
              </div>

              {/* Compact 3-Tile Stat Strip */}
              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0 rounded-xl border border-white/10 bg-white/6 p-2.5">
                  <p className="truncate text-[9px] font-bold tracking-wider text-white/60 uppercase sm:text-[10px]">
                    Saved
                  </p>
                  <p className="mt-0.5 truncate font-display text-sm font-bold text-[#f3d88e] tabular-nums sm:text-lg">
                    {formatPrice(totalSaved)}
                  </p>
                </div>
                <div className="min-w-0 rounded-xl border border-white/10 bg-white/6 p-2.5">
                  <p className="truncate text-[9px] font-bold tracking-wider text-white/60 uppercase sm:text-[10px]">
                    VIP Orders
                  </p>
                  <p className="mt-0.5 font-display text-sm font-bold text-white tabular-nums sm:text-lg">
                    {history?.summary.discounted_orders_count ?? 0}
                  </p>
                </div>
                <div className="min-w-0 rounded-xl border border-white/10 bg-white/6 p-2.5">
                  <p className="truncate text-[9px] font-bold tracking-wider text-white/60 uppercase sm:text-[10px]">
                    Perks
                  </p>
                  <p className="mt-0.5 font-display text-sm font-bold text-white tabular-nums sm:text-lg">
                    {history?.summary.perks_redeemed_count ?? 0}
                  </p>
                </div>
              </div>

              {/* Payback / Membership Fee Status Meter */}
              <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-white/85">
                    {history?.summary.paid_for_itself
                      ? 'Your pass has paid for itself!'
                      : totalFeesPaid > 0
                        ? `Payback progress (${formatPrice(totalSaved)} / ${formatPrice(totalFeesPaid)})`
                        : history?.summary.has_legacy_waiver
                          ? 'Legacy / Waived VIP Membership'
                          : 'Active VIP Savings'}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
                      history?.summary.paid_for_itself
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-white/10 text-[#f3d88e]',
                    )}
                  >
                    {history?.summary.paid_for_itself ? (
                      <>
                        <Sparkles className="size-2.5" aria-hidden /> 100%+ ROI
                      </>
                    ) : totalFeesPaid > 0 ? (
                      `${paybackPercent}%`
                    ) : (
                      '₱0 Fee'
                    )}
                  </span>
                </div>
                {totalFeesPaid > 0 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${paybackPercent}%` }}
                      transition={{ duration: 0.45, ease: 'easeOut' }}
                      className="h-full rounded-full bg-linear-to-r from-[#d9b15e] to-emerald-400"
                    />
                  </div>
                )}
              </div>

              {/* Inline Live Perk Status Chips */}
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                    <Percent className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">
                      {config.discount_percent}% Off Every Order
                    </p>
                    <p className="truncate text-[10px] text-white/65">
                      Auto online · Scan QR at POS
                    </p>
                  </div>
                </div>

                <div
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl border px-3 py-2',
                    bday.eligible_now
                      ? 'border-[#d9b15e]/45 bg-[#d9b15e]/15'
                      : 'border-white/10 bg-white/5',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg',
                      bday.eligible_now
                        ? 'bg-[#d9b15e]/25 text-[#f6e3b3]'
                        : 'bg-amber-400/15 text-amber-200',
                    )}
                  >
                    <Cake className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">
                      Birthday Free Drink
                    </p>
                    {bday.claimed_this_year ? (
                      <p className="truncate text-[10px] text-emerald-300">
                        Claimed ({bday.claim_code})
                      </p>
                    ) : bday.eligible_now ? (
                      <p className="truncate text-[10px] font-semibold text-[#f6e3b3]">
                        Ready to claim this month!
                      </p>
                    ) : bday.birthday_set ? (
                      <p className="truncate text-[10px] text-white/65">
                        {bday.birth_month} perk · Locked while active
                      </p>
                    ) : (
                      <Link
                        to="/account/profile"
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#f3d88e] hover:underline"
                      >
                        Set birthday <ArrowRight className="size-2.5" aria-hidden />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative space-y-3">
            {/* Compact Non-Active Header */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1 text-[10px] font-bold tracking-[0.18em] text-[#e6c884] uppercase">
                  <Crown className="size-3" aria-hidden /> VIP Membership
                </p>
                <h2 className="mt-0.5 font-display text-xl font-bold leading-tight text-white sm:text-2xl">
                  Arbiter Pass
                </h2>
                <p className="mt-0.5 max-w-xl text-xs text-white/75">
                  Reach <strong className="text-white">{formatPrice(spend.threshold)}</strong> in completed orders, then activate with a{' '}
                  <strong className="text-white">{formatPrice(membershipFee)}</strong> annual fee for{' '}
                  <strong className="text-[#f3d88e]">{config.discount_percent}% off</strong> every order &amp; a free birth-month drink.
                </p>
              </div>
              <Badge tone={isPending ? 'light' : 'dark'} className="shrink-0 capitalize">
                {isPending ? 'Pending Verification' : pass?.status ?? (spend.qualified ? 'Qualified' : 'In Progress')}
              </Badge>
            </div>

            {/* Compact 3-Step Horizontal Stepper */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              {steps.map((st) => (
                <div
                  key={st.num}
                  className={cn(
                    'flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-[10px] font-semibold sm:px-3 sm:py-2 sm:text-xs',
                    st.done
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                      : st.current
                        ? 'border-[#d9b15e]/50 bg-[#d9b15e]/15 text-[#f6e3b3]'
                        : 'border-white/10 bg-white/5 text-white/55',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-4.5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold sm:size-5',
                      st.done
                        ? 'bg-emerald-400 text-[#09150d]'
                        : st.current
                          ? 'bg-[#d9b15e] text-[#0e1410]'
                          : 'bg-white/10 text-white/65',
                    )}
                  >
                    {st.done ? <Check className="size-3" strokeWidth={3} aria-hidden /> : st.num}
                  </span>
                  <span className="truncate">{st.label}</span>
                </div>
              ))}
            </div>

            {/* Spend Progress Bar */}
            <div className="rounded-xl border border-white/10 bg-white/6 p-3 sm:p-3.5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[10px] font-bold tracking-wider text-[#e6c884] uppercase">
                    Step 1 · Qualification Spend
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-white tabular-nums sm:text-xl">
                    {formatPrice(spend.total_settled_spend)}{' '}
                    <span className="text-xs font-normal text-white/60">
                      / {formatPrice(spend.threshold)}
                    </span>
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-300 tabular-nums">
                  {spend.progress_percent}%
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${spend.progress_percent}%` }}
                  transition={{ duration: 0.45, ease: 'easeOut' }}
                  className="h-full rounded-full bg-linear-to-r from-[#d9b15e] to-emerald-400"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-white/75">
                  {spend.qualified
                    ? `Qualified! Complete Step 2 (${formatPrice(membershipFee)} fee) below.`
                    : `${formatPrice(spend.remaining)} more in completed orders to qualify.`}
                </p>
                {!spend.qualified && (
                  <ButtonLink
                    to="/menu"
                    size="sm"
                    className="h-7 bg-[#d9b15e] px-3 text-[11px] text-[#0e1410] hover:bg-[#e6c884]"
                  >
                    Browse Menu <ArrowRight className="size-3" aria-hidden />
                  </ButtonLink>
                )}
              </div>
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
              <div className="flex items-start gap-2.5 rounded-xl border border-[#d9b15e]/35 bg-[#d9b15e]/12 px-3.5 py-2.5 text-xs text-[#f6e3b3]">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="space-y-0.5">
                  <p className="font-bold">Under review &amp; fee verification</p>
                  <p className="text-[11px] opacity-90">
                    {pass?.applied_at ? formatDate(pass.applied_at) : 'Submitted'} ·{' '}
                    <strong>{formatPrice(pass?.application_fee_amount ?? membershipFee)}</strong> ·{' '}
                    <strong>{pass?.application_payment_method === 'gcash' ? 'GCash' : 'Pay at Counter'}</strong>
                    {pass?.application_payment_reference ? (
                      <>
                        {' '}· Ref: <span className="font-mono font-bold">{pass.application_payment_reference}</span>
                      </>
                    ) : null}
                  </p>
                </div>
              </div>
            ) : (
              spend.qualified && (
                <form
                  onSubmit={(e) => void handleApply(e)}
                  className="space-y-3 rounded-xl border border-[#d9b15e]/35 bg-white/6 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-bold tracking-wider text-[#e6c884] uppercase">
                      Step 2 · Activate Membership
                    </p>
                    <span className="rounded-full bg-[#d9b15e]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#f6e3b3] tabular-nums">
                      {formatPrice(membershipFee)} / {config.validity_months} mo
                    </span>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setPaymentChoice('counter')}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors',
                        paymentChoice === 'counter'
                          ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                          : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30',
                      )}
                    >
                      <Store className="size-4 shrink-0 text-[#e6c884]" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-xs font-bold">Pay at Counter</p>
                        <p className="truncate text-[10px] opacity-80">Cash or GCash on visit.</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentChoice('gcash')}
                      className={cn(
                        'flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors',
                        paymentChoice === 'gcash'
                          ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                          : 'border-white/15 bg-white/5 text-white/75 hover:border-white/30',
                      )}
                    >
                      <Smartphone className="size-4 shrink-0 text-[#e6c884]" aria-hidden />
                      <div className="min-w-0">
                        <p className="text-xs font-bold">Pay via GCash</p>
                        <p className="truncate text-[10px] opacity-80">Submit ref # for faster review.</p>
                      </div>
                    </button>
                  </div>

                  {paymentChoice === 'gcash' && (
                    <div className="space-y-2.5 rounded-xl border border-sky-300/30 bg-sky-950/45 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold tracking-wider text-sky-200 uppercase">Send GCash to</p>
                          <p className="font-mono text-sm font-bold text-white">{gcashNumber}</p>
                          <p className="truncate text-[11px] text-sky-100/90">{gcashAccountName}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyText(gcashNumber.replace(/\s+/g, ''), 'gcash')}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-white/12 px-2.5 text-[11px] font-semibold text-white hover:bg-white/20"
                        >
                          {copiedGcash ? <Check className="size-3 text-emerald-300" aria-hidden /> : <Copy className="size-3" aria-hidden />}
                          {copiedGcash ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <Field label="GCash Reference No. (optional)" className="text-white">
                        {(p) => (
                          <Input
                            {...p}
                            value={gcashReference}
                            onChange={(e) => setGcashReference(e.target.value)}
                            placeholder="e.g., 1029 3847 5610"
                            className="h-9 bg-white text-xs text-brand-black"
                          />
                        )}
                      </Field>
                    </div>
                  )}

                  {!bday.birthday_set && (
                    <Field label="Your Birthday (for free birth-month drink)" className="text-white">
                      {(p) => (
                        <Input
                          {...p}
                          type="date"
                          required
                          value={birthdayInput}
                          onChange={(e) => setBirthdayInput(e.target.value)}
                          className="h-9 bg-white text-xs text-brand-black"
                        />
                      )}
                    </Field>
                  )}

                  <Button type="submit" size="sm" loading={applyPass.isPending} className="w-full sm:w-auto">
                    <Crown className="size-3.5" aria-hidden /> Submit Application
                  </Button>
                </form>
              )
            )}
          </div>
        )}
      </section>

      {/* Early / Expired Renewal Request Banner */}
      {pass?.renewal_eligible && (
        <section className="overflow-hidden rounded-2xl border border-[#d9b15e]/45 bg-linear-to-br from-[#1b170e] via-[#171d17] to-[#0f1712] p-4 text-white shadow-soft sm:rounded-3xl sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.18em] text-[#e6c884] uppercase">
                <RotateCw className="size-3.5" aria-hidden />
                {pass.status === 'expired' ? 'Membership Expired · Renew' : 'Early Renewal Available'}
              </p>
              <h3 className="font-display text-base font-bold text-white sm:text-lg">
                {pass.status === 'expired'
                  ? 'Renew your Arbiter Pass to restore VIP perks'
                  : `Extend your VIP Pass for another ${config.validity_months} months`}
              </h3>
              <p className="text-xs text-white/70">
                Renewal fee: <strong className="text-[#f3d88e]">{formatPrice(renewalFee)}</strong>
                {pass.status !== 'expired' && typeof pass.days_until_expiry === 'number' && (
                  <> · <strong>{Math.max(0, pass.days_until_expiry)} day{pass.days_until_expiry === 1 ? '' : 's'}</strong> left (no interruption to your active VIP perks).</>
                )}
              </p>
            </div>
            {!renewOpen && (
              <Button
                size="sm"
                className="bg-[#d9b15e] text-[#0e1410] hover:bg-[#e6c884]"
                onClick={() => {
                  setRenewMethod(pass.renewal_payment_method === 'gcash' ? 'gcash' : 'counter');
                  setRenewRef(pass.renewal_payment_reference ?? '');
                  setRenewOpen(true);
                }}
              >
                {pass.renewal_requested_at ? 'Update Renewal Request' : 'Renew Membership'}
              </Button>
            )}
          </div>

          {pass.renewal_requested_at && !renewOpen && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#d9b15e]/35 bg-[#d9b15e]/12 px-3 py-2 text-xs text-[#f6e3b3]">
              <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                <p className="font-bold">Renewal request submitted — waiting for Admin verification</p>
                <p className="text-[11px] opacity-90">
                  {formatDate(pass.renewal_requested_at)} ·{' '}
                  <strong>{formatPrice(pass.renewal_fee_amount ?? renewalFee)}</strong> ·{' '}
                  <strong>{pass.renewal_payment_method === 'gcash' ? 'GCash' : 'Pay at Counter'}</strong>
                  {pass.renewal_payment_reference ? ` · Ref: ${pass.renewal_payment_reference}` : ''}
                </p>
              </div>
            </div>
          )}

          {renewOpen && (
            <form
              className="mt-3 space-y-2.5 rounded-xl border border-white/12 bg-white/6 p-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setFeedback(null);
                try {
                  await requestRenewal.mutateAsync({
                    payment_method: renewMethod,
                    payment_reference: renewMethod === 'gcash' && renewRef.trim() ? renewRef.trim() : undefined,
                  });
                  setRenewOpen(false);
                  setFeedback({
                    tone: 'green',
                    text: 'Renewal request submitted! Our team will verify your payment and extend your Arbiter Pass.',
                  });
                } catch (err) {
                  setFeedback({ tone: 'red', text: errorMessage(err) });
                }
              }}
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRenewMethod('counter')}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                    renewMethod === 'counter'
                      ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                      : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10',
                  )}
                >
                  <Store className="size-4 shrink-0 text-[#f3d88e]" aria-hidden />
                  <span>
                    <strong className="block">Pay at Counter</strong>
                    <span className="text-[10px] opacity-75">Cash / QR in-store</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRenewMethod('gcash')}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors',
                    renewMethod === 'gcash'
                      ? 'border-[#d9b15e] bg-[#d9b15e]/15 text-white'
                      : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10',
                  )}
                >
                  <Smartphone className="size-4 shrink-0 text-[#f3d88e]" aria-hidden />
                  <span>
                    <strong className="block">GCash Transfer</strong>
                    <span className="text-[10px] opacity-75">{gcashNumber}</span>
                  </span>
                </button>
              </div>

              {renewMethod === 'gcash' && (
                <div className="space-y-1.5 rounded-lg border border-sky-400/25 bg-sky-500/10 p-2.5 text-[11px] text-sky-100">
                  <p>
                    Send <strong>{formatPrice(renewalFee)}</strong> to <strong>{gcashAccountName}</strong> ({gcashNumber})
                  </p>
                  <Input
                    value={renewRef}
                    onChange={(e) => setRenewRef(e.target.value)}
                    placeholder="GCash reference number (optional)"
                    className="h-9 bg-white text-xs text-brand-black"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-white/80 hover:bg-white/10 hover:text-white"
                  onClick={() => setRenewOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  loading={requestRenewal.isPending}
                  className="bg-[#d9b15e] text-[#0e1410] hover:bg-[#e6c884]"
                >
                  Submit Renewal Request
                </Button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* COMPACT TABBED WORKSPACE */}
      <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft sm:rounded-3xl">
        <div
          className="flex items-center gap-1 overflow-x-auto border-b border-ink-100 px-3 py-2.5 sm:px-4"
          role="tablist"
          aria-label="Arbiter Pass details"
        >
          {workspaceTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                activeTab === t.id
                  ? 'bg-brand-green-dark text-white'
                  : 'text-ink-600 hover:bg-ink-100 hover:text-brand-black',
              )}
            >
              {t.liveDot && (
                <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              )}
              {t.label}
              {t.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums',
                    activeTab === t.id
                      ? 'bg-white/20 text-white'
                      : 'bg-ink-100 text-ink-600',
                  )}
                >
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-3.5 sm:p-4">
          {/* TAB 1: ACTIVITY & SAVINGS */}
          {activeTab === 'activity' && (
            <div className="space-y-3">
              {history && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {(
                    [
                      ['all', 'All'],
                      ['discounts', `Discounts (${history.discounts.length})`],
                      ['perks', `Perks (${history.perks.length})`],
                      ['payments', `Fees (${history.payments.length})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setHistoryFilter(id);
                        setShowAllHistory(false);
                      }}
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                        historyFilter === id
                          ? 'bg-brand-black text-white'
                          : 'bg-ink-100 text-ink-600 hover:bg-ink-200',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {visibleHistory.length === 0 ? (
                <div className="rounded-xl border border-dashed border-ink-200 px-4 py-6 text-center">
                  <QrCode className="mx-auto size-6 text-ink-300" aria-hidden />
                  <p className="mt-1.5 text-xs font-semibold text-brand-black">No activity recorded yet</p>
                  <p className="mt-0.5 text-[11px] text-ink-500">
                    Discounts from completed Online &amp; POS orders, birthday drinks, and fee receipts appear here.
                  </p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-ink-100 rounded-xl border border-ink-100">
                    {visibleHistory.map((item) => {
                      if (item.kind === 'discount') {
                        const d = item.data;
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs sm:px-3.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-leaf-50 text-brand-green-dark">
                                <Receipt className="size-4" aria-hidden />
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {d.channel === 'online' ? (
                                    <Link
                                      to={`/account/orders/${d.order_id}`}
                                      className="truncate font-mono font-bold text-brand-black hover:text-brand-green-dark hover:underline"
                                    >
                                      {d.order_number}
                                    </Link>
                                  ) : (
                                    <span className="truncate font-mono font-bold text-brand-black">{d.order_number}</span>
                                  )}
                                  <Badge tone={d.channel === 'pos' ? 'dark' : 'green'} className="px-2 py-0 text-[10px] uppercase">
                                    {d.channel}
                                  </Badge>
                                </div>
                                <p className="truncate text-[11px] text-ink-500 tabular-nums">
                                  {d.date ? formatDate(d.date) : '—'} · Paid {formatPrice(d.total_amount)}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 font-display text-xs font-bold text-brand-green-dark tabular-nums sm:text-sm">
                              -{formatPrice(d.discount_amount)}
                            </span>
                          </li>
                        );
                      }

                      if (item.kind === 'perk') {
                        const pk = item.data;
                        return (
                          <li key={item.id} className="flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs sm:px-3.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                                <Cake className="size-4" aria-hidden />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-brand-black">{pk.title}</p>
                                <p className="truncate text-[11px] text-ink-500">
                                  {formatDate(pk.redeemed_at)}
                                  {pk.claim_code ? ` · ${pk.claim_code}` : ''}
                                </p>
                              </div>
                            </div>
                            <Badge tone="muted" className="shrink-0 bg-amber-50 px-2 py-0.5 text-[10px] text-amber-800 ring-amber-200">
                              Redeemed
                            </Badge>
                          </li>
                        );
                      }

                      const pm = item.data;
                      return (
                        <li key={item.id} className="flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs sm:px-3.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-brand-black">
                              <Banknote className="size-4" aria-hidden />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-brand-black">
                                {ENTRY_TYPE_LABELS[pm.entry_type] ?? pm.entry_type}
                              </p>
                              <p className="truncate text-[11px] text-ink-500">
                                {pm.paid_at ? formatDate(pm.paid_at) : '—'} ·{' '}
                                {pm.is_legacy ? 'Legacy / Waived' : PAYMENT_METHOD_LABELS[pm.payment_method] ?? pm.payment_method}
                                {pm.reference_number ? ` · Ref ${pm.reference_number}` : ''}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 font-display text-xs font-bold text-brand-black tabular-nums sm:text-sm">
                            {pm.is_legacy || pm.payment_method === 'waived' ? 'Waived' : formatPrice(pm.amount)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {combinedHistory.length > 6 && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowAllHistory((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-full border border-ink-200 bg-white px-3.5 py-1 text-[11px] font-semibold text-ink-700 hover:bg-ink-50"
                      >
                        {showAllHistory ? (
                          <>
                            <ChevronUp className="size-3.5" aria-hidden /> Show Less
                          </>
                        ) : (
                          <>
                            <ChevronDown className="size-3.5" aria-hidden /> Show All ({combinedHistory.length})
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 1.5: MONTHLY PERKS */}
          {activeTab === 'monthly_perks' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
                <span>Show your Arbiter Pass QR at the counter to redeem or track progress.</span>
                <Badge tone="muted">Dine-in &amp; Take-out</Badge>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {monthlyPerks.map((pk) => {
                  const isChallenge = pk.perk_kind === 'challenge';
                  const pct = isChallenge
                    ? Math.min(100, Math.round((pk.current_count / Math.max(1, pk.target_count)) * 100))
                    : 0;
                  const isWindowActive = pk.perk_kind === 'time_window' && pk.is_window_active && !pk.is_claimed;

                  return (
                    <article
                      key={pk.id}
                      className={cn(
                        'flex flex-col justify-between gap-2 rounded-xl border p-3 text-xs transition-colors',
                        isWindowActive
                          ? 'border-brand-green/35 bg-leaf-50/60'
                          : pk.is_claimed
                            ? 'border-ink-200 bg-ink-50/60 opacity-80'
                            : 'border-ink-100 bg-white',
                      )}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="inline-flex items-center rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-bold text-ink-700">
                            {PERK_KIND_LABELS[pk.perk_kind] ?? pk.perk_kind}
                          </span>
                          {pk.is_claimed ? (
                            <Badge tone="green" className="px-2 py-0.5 text-[10px]">
                              <Check className="size-3" aria-hidden /> Claimed
                            </Badge>
                          ) : isWindowActive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-green-dark px-2 py-0.5 text-[10px] font-bold text-white">
                              <span className="size-1.5 animate-pulse rounded-full bg-emerald-300" aria-hidden />
                              Active Now
                            </span>
                          ) : !pk.is_window_active && pk.window_reason ? (
                            <span className="text-[10px] font-semibold text-amber-800">
                              {pk.window_reason}
                            </span>
                          ) : null}
                        </div>

                        <h4 className="font-display text-sm font-bold leading-snug text-brand-black">
                          {pk.title}
                        </h4>
                        <p className="text-xs font-semibold text-brand-green-dark">
                          → {pk.reward_text}
                        </p>
                        {(pk.is_free_item || pk.discount_amount > 0 || (pk.applicable_category_names?.length ?? 0) > 0 || pk.min_order_amount > 0 || pk.max_uses_per_day || pk.verification_mode === 'otp_or_id' || pk.daily_limit_reached) && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            {pk.is_free_item && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                                FREE {pk.reward_quantity || 1}× {pk.reward_product_name || 'Item'} at POS
                              </span>
                            )}
                            {!pk.is_free_item && pk.discount_amount > 0 && (
                              <span className="rounded-full bg-leaf-100 px-2 py-0.5 text-[10px] font-bold text-brand-green-dark">
                                -{formatPrice(pk.discount_amount)} at POS · stacks w/ VIP
                              </span>
                            )}
                            {(pk.applicable_category_names?.length ?? 0) > 0 && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                                Applies to: {pk.applicable_category_names.join(', ')}
                              </span>
                            )}
                            {pk.daily_limit_reached && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                Daily limit reached
                              </span>
                            )}
                            {pk.min_order_amount > 0 && (
                              <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-600">
                                Min {formatPrice(pk.min_order_amount)}
                              </span>
                            )}
                            {pk.max_uses_per_day && (
                              <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-600">
                                {pk.max_uses_per_day}/day
                              </span>
                            )}
                            {pk.verification_mode === 'otp_or_id' && (
                              <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                                PIN or Valid ID
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {isChallenge && (
                        <div className="space-y-1 pt-1">
                          <div className="flex items-center justify-between text-[10px] font-semibold text-ink-600 tabular-nums">
                            <span>Progress</span>
                            <span>
                              {pk.current_count} / {pk.target_count}
                              {pk.completed_cycles > 0 ? ` · ${pk.completed_cycles}× redeemed` : ''}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
                            <div
                              className="h-full rounded-full bg-linear-to-r from-[#d9b15e] to-brand-green-dark transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: VIP EXCLUSIVES */}
          {activeTab === 'exclusives' && isActive && (
            vipNews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-ink-200 px-4 py-6 text-center">
                <Sparkles className="mx-auto size-6 text-[#d9b15e]" aria-hidden />
                <p className="mt-1.5 text-xs font-semibold text-brand-black">No VIP drops right now</p>
                <p className="mt-0.5 text-[11px] text-ink-500">
                  Early coffee releases, cupping invites, and members-only promos will appear here.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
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
                      <div className="p-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.is_pinned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                              <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                              Pinned
                            </span>
                          )}
                          <span
                            className={cn(
                              'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                              meta.badgeClass,
                            )}
                          >
                            {meta.label}
                          </span>
                          {item.published_at && (
                            <span className="text-[10px] text-ink-500">{formatDate(item.published_at)}</span>
                          )}
                        </div>
                        <h4 className="mt-1.5 font-display text-sm font-bold text-brand-black">{item.title}</h4>
                        <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-ink-700">
                          {item.content}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          )}

          {/* TAB 3: BENEFITS & RULES */}
          {activeTab === 'benefits' && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-leaf-50 text-brand-green-dark">
                  <Percent className="size-4" aria-hidden />
                </span>
                <div>
                  <h4 className="text-xs font-bold text-brand-black">{config.discount_percent}% Off Entire Order</h4>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
                    Auto-applied on Online Checkout and via QR scan at POS. Non-stackable with Senior/PWD or promos.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <Cake className="size-4" aria-hidden />
                </span>
                <div>
                  <h4 className="text-xs font-bold text-brand-black">Complimentary Birthday Drink</h4>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
                    Redeem 1 free drink during your birth month.
                    {isActive && bday.birthday_set && (
                      <span className="mt-1 inline-flex items-center gap-1 font-medium text-ink-500">
                        <Lock className="size-3" aria-hidden /> Birthday is locked while pass is active.
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <QrCode className="size-4" aria-hidden />
                </span>
                <div>
                  <h4 className="text-xs font-bold text-brand-black">Digital &amp; Physical Card</h4>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
                    Tap your card to flip between front &amp; scannable QR. Ask staff for your printed CR80 VIP card.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink-100 text-brand-black">
                  <ShieldCheck className="size-4" aria-hidden />
                </span>
                <div>
                  <h4 className="text-xs font-bold text-brand-black">Qualification &amp; Renewal</h4>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-600">
                    Qualify at {formatPrice(spend.threshold)} completed orders. Activate for {formatPrice(membershipFee)} ({config.validity_months} mo); renewals are {formatPrice(renewalFee)}.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* POS Quick-Scan Full QR Modal */}
      {isActive && pass && (
        <Modal
          open={qrModalOpen}
          onClose={() => setQrModalOpen(false)}
          title="Scan Arbiter Pass at Counter"
          maxWidthClass="sm:max-w-sm"
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void copyText(pass.pass_number, 'pass')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-200 px-3.5 text-xs font-semibold text-brand-black hover:bg-ink-50"
              >
                {copiedPass ? <Check className="size-3.5 text-brand-green-dark" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
                {copiedPass ? 'Copied!' : 'Copy Pass No.'}
              </button>
              <Button size="sm" onClick={() => setQrModalOpen(false)}>
                Done
              </Button>
            </div>
          }
        >
          <div className="space-y-3 text-center">
            <ArbiterPassCard
              passNumber={pass.pass_number}
              cardNumber={pass.card_number}
              memberName={pass.member_name}
              expiresAt={pass.expires_at}
              side="back"
              className="mx-auto max-w-60 sm:max-w-64"
            />
            <div className="space-y-0.5">
              {pass.card_number && (
                <p className="font-mono text-sm font-bold text-brand-black">{pass.card_number}</p>
              )}
              <p className="font-mono text-xs text-ink-500">{pass.pass_number}</p>
            </div>

            <div className="rounded-2xl border border-ink-200 bg-ink-50/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold tracking-wider text-ink-500 uppercase">
                <ShieldCheck className="size-3.5 text-brand-green-dark" aria-hidden />
                Counter Security Code (2-Min PIN)
              </div>
              {counterOtp && otpSecondsLeft > 0 ? (
                <div className="mt-2 space-y-1">
                  <p className="font-mono text-3xl font-extrabold tracking-[0.28em] text-brand-green-dark tabular-nums">
                    {counterOtp.otp}
                  </p>
                  <p className="text-[11px] font-medium text-ink-600 tabular-nums">
                    Expires in {Math.floor(otpSecondsLeft / 60)}:{String(otpSecondsLeft % 60).padStart(2, '0')} · Single-use
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-[11px] text-ink-500">
                  Needed only when redeeming verified VIP perks (or present a valid ID).
                </p>
              )}
              <button
                type="button"
                disabled={generateOtp.isPending}
                onClick={() => void handleGenerateOtp()}
                className="mt-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-brand-green-dark px-3.5 text-xs font-semibold text-white hover:bg-brand-green disabled:opacity-50"
              >
                <RotateCw className={cn('size-3', generateOtp.isPending && 'animate-spin')} aria-hidden />
                {counterOtp && otpSecondsLeft > 0 ? 'Refresh PIN' : 'Generate 4-Digit PIN'}
              </button>
              {generateOtp.isError && (
                <p className="mt-1.5 text-[11px] text-red-600">{errorMessage(generateOtp.error)}</p>
              )}
            </div>

            <p className="inline-flex items-center gap-1 text-[11px] text-ink-500">
              <RotateCw className="size-3" aria-hidden /> Show this QR to the barista before paying
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
