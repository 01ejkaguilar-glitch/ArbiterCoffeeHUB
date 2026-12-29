import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Coffee,
  Copy,
  ExternalLink,
  Gift,
  Maximize2,
  QrCode,
  Sparkles,
  Ticket,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useRedeemReward, useRewards } from '@/lib/customerQueries';
import { errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

const HEX_CLIP = 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)';

/** Subtle botanical coffee branch & bean line-art watermark for the loyalty card. */
function CardBotanicalArt() {
  return (
    <svg
      viewBox="0 0 260 220"
      fill="none"
      aria-hidden
      className="pointer-events-none absolute -right-8 -bottom-10 h-56 w-64 text-white opacity-[0.09] sm:h-64 sm:w-72"
    >
      <path
        d="M28 206C76 154 134 102 224 22"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M92 146C70 132 60 108 66 86C88 86 112 96 122 118C112 128 102 138 92 146Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M144 98C124 80 116 58 122 36C144 38 166 50 174 72C164 80 154 90 144 98Z"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M108 134C132 136 156 148 168 170C146 176 122 170 104 152"
        stroke="currentColor"
        strokeWidth="2"
      />
      <ellipse cx="192" cy="118" rx="18" ry="26" transform="rotate(-24 192 118)" stroke="currentColor" strokeWidth="2.2" />
      <path d="M182 95C194 110 190 126 202 141" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="222" cy="158" rx="13" ry="19" transform="rotate(28 222 158)" stroke="currentColor" strokeWidth="2" />
      <path d="M230 141C218 154 226 164 214 175" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="88" cy="54" r="4" fill="currentColor" />
      <circle cx="176" cy="24" r="3" fill="currentColor" />
      <circle cx="224" cy="90" r="3.5" fill="currentColor" />
    </svg>
  );
}

/** Stylized coffee-bean + leaf emblem rendered inside earned stamp hexagons. */
function CoffeeLeafStampIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden className={className}>
      <ellipse
        cx="16"
        cy="16"
        rx="8.5"
        ry="11.5"
        transform="rotate(-22 16 16)"
        fill="currentColor"
      />
      <path
        d="M12.2 6.8C17.2 12.2 14.8 19.6 19.8 25.2"
        stroke="#006837"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M24.2 6.2C20.8 6.4 18.8 8.3 18.2 10.6C21 10.8 23.4 9.1 24.2 6.2Z"
        fill="#a7f3d0"
      />
    </svg>
  );
}

export default function RewardsPage() {
  const { data, isLoading } = useRewards();
  const redeem = useRedeemReward();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLargeUrl, setQrLargeUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [selectedStamp, setSelectedStamp] = useState<number | null>(null);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [historyTab, setHistoryTab] = useState<'stamps' | 'past'>('stamps');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cardNumber = data?.card?.card_number ?? '';

  useEffect(() => {
    if (!cardNumber) return;
    let active = true;
    QRCode.toDataURL(cardNumber, {
      width: 220,
      margin: 1,
      color: { dark: '#006837', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    QRCode.toDataURL(cardNumber, {
      width: 360,
      margin: 2,
      color: { dark: '#004d28', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrLargeUrl(url);
      })
      .catch(() => {
        if (active) setQrLargeUrl('');
      });

    return () => {
      active = false;
    };
  }, [cardNumber]);

  useEffect(() => {
    if (!qrModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQrModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [qrModalOpen]);

  const handleCopyCard = async () => {
    if (!cardNumber) return;
    try {
      await navigator.clipboard.writeText(cardNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyVoucher = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleClaim = async (rewardType: 'starter' | 'coffee', cardId?: number) => {
    setError(null);
    setMessage(null);
    try {
      const res = await redeem.mutateAsync({ rewardType, cardId });
      setMessage(`Claimed ${res.data.title}! Show code ${res.data.claim_code} to our barista.`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (isLoading || !data) {
    return (
      <div className="min-w-0 space-y-3 sm:space-y-5">
        <Skeleton className="h-80 rounded-3xl" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-36 rounded-3xl" />
          <Skeleton className="h-36 rounded-3xl" />
        </div>
        <Skeleton className="h-44 rounded-3xl" />
      </div>
    );
  }

  const { card, unclaimed_rewards: unclaimedRewards, rules, past_cards: pastCards } = data;
  const stampsByNumber = new Map(card.stamps.map((s) => [s.stamp_number, s]));
  const progressPct = Math.min(100, Math.round((card.stamps_count / card.max_stamps) * 100));
  const starterPct = Math.round((rules.starter_milestone / card.max_stamps) * 100);

  // Default inspector target: latest earned stamp, or next stamp to earn
  const activeStampNum =
    selectedStamp ?? (card.stamps_count > 0 ? card.stamps_count : 1);
  const inspectedStamp = stampsByNumber.get(activeStampNum);
  const isInspectedStarter = activeStampNum === rules.starter_milestone;
  const isInspectedCoffee = activeStampNum === rules.coffee_milestone;
  const starterMilestoneInfo = card.milestones.find((m) => m.type === 'starter');
  const coffeeMilestoneInfo = card.milestones.find((m) => m.type === 'coffee');

  const journeyCaption =
    card.stamps_count >= card.max_stamps
      ? 'All 10 stamps earned! Claim your rewards below.'
      : card.stamps_count < rules.starter_milestone
        ? `${rules.starter_milestone - card.stamps_count} more stamp${rules.starter_milestone - card.stamps_count === 1 ? '' : 's'} to unlock a Free Starter`
        : `${card.max_stamps - card.stamps_count} more stamp${card.max_stamps - card.stamps_count === 1 ? '' : 's'} to unlock a Free Coffee`;

  return (
    <div className="min-w-0 space-y-3 sm:space-y-5">
      <Seo title="Loyalty Card" path="/account/rewards" />

      {/* Flagship Interactive 10-Stamp Digital Loyalty Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="relative min-w-0 overflow-hidden rounded-3xl bg-linear-to-br from-[#004d28] via-brand-green-dark to-brand-green p-4 text-white shadow-lift sm:p-6"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -top-20 -left-20 size-60 rounded-full bg-emerald-300/15 blur-3xl"
        />
        <CardBotanicalArt />

        <div className="relative space-y-4 sm:space-y-5">
          {/* Card Header */}
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-emerald-200/90 sm:text-[11px]">
                Arbiter Coffee Shop
              </p>
              <h1 className="mt-0.5 font-display text-xl font-bold leading-tight sm:text-2xl">
                10-Stamp Loyalty Card
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-bold tabular-nums text-brand-green-dark shadow-xs">
                {card.stamps_count} / {card.max_stamps} Stamps
              </span>
              {card.expires_at ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold',
                    card.is_expiring_soon ? 'bg-amber-300 text-brand-black' : 'bg-white/15 text-white backdrop-blur-xs',
                  )}
                >
                  <Clock className="size-3" aria-hidden />
                  Exp. {formatDate(card.expires_at)}
                  {card.days_remaining !== null ? ` (${card.days_remaining}d)` : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-xs">
                  <Clock className="size-3" aria-hidden />
                  6-mo validity on 1st stamp
                </span>
              )}
            </div>
          </div>

          {/* Animated Milestone Journey Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-emerald-100/90 sm:text-xs">
              <span className="truncate">{journeyCaption}</span>
              <span className="shrink-0 font-bold tabular-nums text-white">{progressPct}%</span>
            </div>
            <div className="relative flex h-3 items-center">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 0.6, ease: 'easeOut' }}
                  className="h-full rounded-full bg-linear-to-r from-emerald-200 to-white"
                />
              </div>

              {/* Starter Milestone Dot (#5) */}
              <span
                style={{ left: `${starterPct}%` }}
                title="5th Stamp: Free Starter"
                className={cn(
                  'absolute -translate-x-1/2 flex size-5 items-center justify-center rounded-full border-2 text-[9px] font-bold shadow-xs',
                  card.stamps_count >= rules.starter_milestone
                    ? 'border-brand-green-dark bg-amber-300 text-brand-black'
                    : 'border-white/70 bg-brand-green-dark text-white',
                )}
              >
                <Gift className="size-2.5" aria-hidden />
              </span>

              {/* Free Coffee Milestone Dot (#10) */}
              <span
                title="10th Stamp: Free Coffee"
                className={cn(
                  'absolute right-0 flex size-5 items-center justify-center rounded-full border-2 text-[9px] font-bold shadow-xs',
                  card.stamps_count >= rules.coffee_milestone
                    ? 'border-brand-green-dark bg-amber-300 text-brand-black'
                    : 'border-white/70 bg-brand-green-dark text-white',
                )}
              >
                <Coffee className="size-2.5" aria-hidden />
              </span>
            </div>
          </div>

          {/* True 5×2 Interactive Hexagon Stamp Grid (Mobile & Desktop) */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-3">
            {Array.from({ length: card.max_stamps }).map((_, idx) => {
              const num = idx + 1;
              const stamp = stampsByNumber.get(num);
              const isStarter = num === rules.starter_milestone;
              const isCoffee = num === rules.coffee_milestone;
              const filled = Boolean(stamp);
              const isSelected = activeStampNum === num;

              return (
                <motion.button
                  key={num}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setSelectedStamp(num)}
                  aria-pressed={isSelected}
                  aria-label={
                    filled
                      ? `Stamp ${num}, earned`
                      : isStarter
                        ? `Stamp ${num}, unlocks free starter`
                        : isCoffee
                          ? `Stamp ${num}, unlocks free coffee`
                          : `Stamp ${num}, not earned yet`
                  }
                  className="group flex flex-col items-center focus:outline-none"
                >
                  <div
                    className={cn(
                      'relative flex aspect-[1/1.08] w-full max-w-[96px] items-center justify-center p-[2.5px] transition-all duration-200',
                      isSelected && 'scale-105 drop-shadow-[0_0_10px_rgba(255,255,255,0.45)]',
                      filled
                        ? 'bg-emerald-200'
                        : isStarter || isCoffee
                          ? isSelected
                            ? 'bg-amber-300'
                            : 'bg-amber-300/80'
                          : isSelected
                            ? 'bg-white'
                            : 'bg-white/30 group-hover:bg-white/60',
                    )}
                    style={{ clipPath: HEX_CLIP }}
                  >
                    <div
                      className={cn(
                        'flex h-full w-full flex-col items-center justify-center gap-0.5 text-center transition-colors',
                        filled
                          ? 'bg-white text-brand-green-dark'
                          : isStarter || isCoffee
                            ? 'bg-[#004423] text-amber-200'
                            : 'bg-[#004a26]/80 text-white/75 group-hover:bg-[#00552c]',
                      )}
                      style={{ clipPath: HEX_CLIP }}
                    >
                      {filled ? (
                        <>
                          <CoffeeLeafStampIcon className="size-5 sm:size-7" />
                          <span className="text-[9px] font-extrabold leading-none tabular-nums sm:text-[11px]">
                            #{num}
                          </span>
                        </>
                      ) : isStarter ? (
                        <>
                          <UtensilsCrossed className="size-4 sm:size-5" aria-hidden />
                          <span className="text-[8px] font-bold uppercase leading-none tracking-tight sm:text-[10px]">
                            Starter
                          </span>
                        </>
                      ) : isCoffee ? (
                        <>
                          <Coffee className="size-4 sm:size-5" aria-hidden />
                          <span className="text-[8px] font-bold uppercase leading-none tracking-tight sm:text-[10px]">
                            Coffee
                          </span>
                        </>
                      ) : (
                        <span className="font-display text-sm font-bold text-white/80 sm:text-xl">
                          {num}
                        </span>
                      )}
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Interactive Stamp Inspector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-black/20 px-3.5 py-2.5 text-xs backdrop-blur-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full font-bold tabular-nums',
                  inspectedStamp
                    ? 'bg-white text-brand-green-dark'
                    : isInspectedStarter || isInspectedCoffee
                      ? 'bg-amber-300 text-brand-black'
                      : 'bg-white/15 text-white',
                )}
              >
                {inspectedStamp ? <Check className="size-4" /> : activeStampNum}
              </span>
              <div className="min-w-0">
                {inspectedStamp ? (
                  <>
                    <p className="truncate font-semibold text-white">
                      Stamp #{activeStampNum} earned
                      {inspectedStamp.order_number ? ` · ${inspectedStamp.order_number}` : ''}
                    </p>
                    <p className="truncate text-[11px] text-emerald-100/80">
                      {inspectedStamp.stamped_at ? formatDate(inspectedStamp.stamped_at) : ''}
                      {' · '}
                      {inspectedStamp.source === 'pos_order' ? 'In-store POS' : 'Online order'}
                      {inspectedStamp.order_amount !== null
                        ? ` · ${formatPrice(inspectedStamp.order_amount)}`
                        : ''}
                    </p>
                  </>
                ) : isInspectedStarter ? (
                  <>
                    <p className="truncate font-semibold text-amber-200">
                      {starterMilestoneInfo?.title ?? 'Free Selected Starter'} (Stamp #{activeStampNum})
                    </p>
                    <p className="truncate text-[11px] text-white/75">
                      {Math.max(0, rules.starter_milestone - card.stamps_count)} more qualifying stamp
                      {rules.starter_milestone - card.stamps_count === 1 ? '' : 's'} to unlock
                    </p>
                  </>
                ) : isInspectedCoffee ? (
                  <>
                    <p className="truncate font-semibold text-amber-200">
                      {coffeeMilestoneInfo?.title ?? 'Free Coffee of Any Choice'} (Stamp #{activeStampNum})
                    </p>
                    <p className="truncate text-[11px] text-white/75">
                      {Math.max(0, rules.coffee_milestone - card.stamps_count)} more qualifying stamp
                      {rules.coffee_milestone - card.stamps_count === 1 ? '' : 's'} to unlock
                    </p>
                  </>
                ) : (
                  <>
                    <p className="truncate font-semibold text-white">
                      Stamp #{activeStampNum} · Not yet earned
                    </p>
                    <p className="truncate text-[11px] text-white/75">
                      Spend {formatPrice(rules.min_order_amount)}+ dine-in or take-out to earn this stamp
                    </p>
                  </>
                )}
              </div>
            </div>
            <span className="hidden text-[10px] font-medium text-white/55 sm:inline">
              Tap any hex to inspect
            </span>
          </div>

          {/* Integrated QR Pass & Collapsible Rules Footer */}
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur-sm sm:p-4">
            <div className="flex items-center gap-3 sm:gap-4">
              <button
                type="button"
                onClick={() => setQrModalOpen(true)}
                aria-label="Enlarge loyalty card QR code"
                className="group relative shrink-0 overflow-hidden rounded-xl bg-white p-1.5 shadow-soft transition-transform hover:scale-105 active:scale-95"
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for loyalty card ${card.card_number}`}
                    className="size-18 sm:size-22"
                  />
                ) : (
                  <div className="size-18 animate-pulse rounded-lg bg-ink-100 sm:size-22" />
                )}
                <span className="absolute right-1 bottom-1 flex size-5 items-center justify-center rounded-md bg-brand-green-dark/85 text-white opacity-90 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                  <Maximize2 className="size-3" aria-hidden />
                </span>
              </button>

              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-100/80">
                    Scan at Counter POS
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-sm font-bold tracking-wider text-white sm:text-base">
                      {card.card_number}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCard()}
                      aria-label="Copy loyalty card number"
                      className="inline-flex h-6 items-center gap-1 rounded-full bg-white/15 px-2 text-[10px] font-semibold text-white hover:bg-white/25"
                    >
                      {copied ? (
                        <>
                          <Check className="size-3" aria-hidden /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" aria-hidden /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQrModalOpen(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-xs font-bold text-brand-green-dark transition-colors hover:bg-leaf-50"
                  >
                    <QrCode className="size-3.5" aria-hidden /> Show QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRules((v) => !v)}
                    aria-expanded={showRules}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                  >
                    Card Rules
                    <ChevronDown
                      className={cn('size-3.5 transition-transform', showRules && 'rotate-180')}
                      aria-hidden
                    />
                  </button>
                </div>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {showRules && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 space-y-2 border-t border-white/15 pt-3 text-xs text-emerald-50/90">
                    <ul className="space-y-1">
                      <li>• Earn <strong>1 stamp</strong> per single receipt of at least <strong>{formatPrice(rules.min_order_amount)}</strong> (max 1 per order).</li>
                      <li>• Unlock <strong>1 free selected Starter</strong> on the <strong>5th stamp</strong>.</li>
                      <li>• Unlock <strong>1 free Coffee of any choice</strong> on the <strong>10th stamp</strong>.</li>
                      <li>• Valid for <strong>{rules.validity_months} months</strong> from your 1st stamp. <strong>Dine-in &amp; take-out only</strong>.</li>
                      <li>• Show this QR code or Card No. to the barista for POS orders.</li>
                    </ul>
                    {rules.terms_url.startsWith('/') ? (
                      <Link
                        to={rules.terms_url}
                        className="inline-flex items-center gap-1 font-semibold text-amber-200 hover:underline"
                      >
                        Read full Terms &amp; Conditions <ExternalLink className="size-3" aria-hidden />
                      </Link>
                    ) : (
                      <a
                        href={rules.terms_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-amber-200 hover:underline"
                      >
                        Read full Terms &amp; Conditions <ExternalLink className="size-3" aria-hidden />
                      </a>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.section>

      {message && (
        <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-brand-green/30 bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden /> {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Interactive Milestone Reward Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
        {card.milestones.map((m) => {
          const pct = Math.min(100, Math.round((card.stamps_count / m.stamp_required) * 100));
          const remaining = Math.max(0, m.stamp_required - card.stamps_count);
          const isStarter = m.type === 'starter';
          const Icon = isStarter ? UtensilsCrossed : Coffee;

          return (
            <div
              key={m.type}
              className={cn(
                'flex min-w-0 flex-col justify-between rounded-2xl border p-4 shadow-soft transition-shadow sm:rounded-3xl sm:p-5',
                m.claimed
                  ? 'border-ink-100 bg-ink-50/80'
                  : m.unlocked
                    ? 'border-brand-green bg-leaf-50/75 ring-1 ring-brand-green/20'
                    : 'border-ink-100 bg-white',
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-xl',
                        m.unlocked && !m.claimed
                          ? 'bg-brand-green-dark text-white'
                          : 'bg-leaf-50 text-brand-green-dark',
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <Badge tone={m.claimed ? 'muted' : m.unlocked ? 'green' : 'muted'}>
                      {m.stamp_required}th Stamp
                    </Badge>
                  </div>
                  {m.unlocked && !m.claimed && (
                    <span className="inline-flex animate-pulse items-center gap-1 text-[11px] font-bold text-brand-green-dark">
                      <Sparkles className="size-3.5" aria-hidden /> Ready!
                    </span>
                  )}
                </div>

                <h2 className="mt-3 font-display text-lg font-bold text-brand-black sm:text-xl">
                  {m.title}
                </h2>
                <p className="mt-0.5 text-xs text-ink-600 sm:text-sm">{m.description}</p>
              </div>

              <div className="mt-4">
                {m.claimed && m.claim_code ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyVoucher(m.claim_code!)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-brand-green"
                  >
                    <span className="text-xs font-semibold text-ink-500">Voucher code</span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-brand-green-dark sm:text-sm">
                      {m.claim_code}
                      {copiedCode === m.claim_code ? (
                        <Check className="size-3.5 text-brand-green" aria-hidden />
                      ) : (
                        <Copy className="size-3.5 text-ink-400" aria-hidden />
                      )}
                    </span>
                  </button>
                ) : m.unlocked ? (
                  <Button
                    size="sm"
                    loading={redeem.isPending}
                    onClick={() => void handleClaim(m.type)}
                    className="h-10 w-full"
                  >
                    <Gift className="size-4" aria-hidden /> Claim Reward Now
                  </Button>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-ink-500">
                      <span>{remaining} more to unlock</span>
                      <span className="tabular-nums font-semibold text-brand-green-dark">
                        {Math.min(card.stamps_count, m.stamp_required)}/{m.stamp_required}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
                      <div
                        className="h-full rounded-full bg-brand-green transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Unclaimed Rewards from Prior Cards */}
      {unclaimedRewards.length > 0 && (
        <section className="min-w-0 rounded-2xl border border-amber-300 bg-amber-50 p-4 shadow-soft sm:rounded-3xl sm:p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-brand-black sm:text-xl">
            <Ticket className="size-5 text-amber-700" aria-hidden /> Unclaimed Rewards from Previous Card
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {unclaimedRewards.map((r) => (
              <div key={`${r.card_id}-${r.reward_type}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-3.5">
                <div className="min-w-0">
                  <p className="truncate font-mono text-[11px] font-semibold text-ink-500">{r.card_number}</p>
                  <p className="truncate text-sm font-semibold text-brand-black">{r.title}</p>
                  {r.expires_at && (
                    <p className="text-[11px] text-ink-500">Expires {formatDate(r.expires_at)}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  loading={redeem.isPending}
                  onClick={() => void handleClaim(r.reward_type, r.card_id)}
                  className="shrink-0"
                >
                  Claim
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Compact Stamp History & Previous Cards */}
      <section className="min-w-0 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft sm:rounded-3xl sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-brand-black sm:text-xl">
            {historyTab === 'stamps' ? 'Stamp History' : 'Previous Cards'}
          </h2>

          {pastCards.length > 0 && (
            <div className="inline-flex rounded-full border border-ink-200 bg-ink-50/70 p-0.5">
              {(
                [
                  ['stamps', `Stamps (${card.stamps.length})`],
                  ['past', `Past Cards (${pastCards.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHistoryTab(key)}
                  className={cn(
                    'h-7 rounded-full px-3 text-[11px] font-semibold transition-colors',
                    historyTab === key
                      ? 'bg-brand-green-dark text-white'
                      : 'text-ink-600 hover:text-brand-black',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {historyTab === 'stamps' ? (
          card.stamps.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ink-200 bg-ink-50/70 px-3.5 py-5 text-center text-xs text-ink-500 sm:px-4 sm:py-8 sm:text-sm">
              No stamps on this card yet. Place a dine-in or take-out order of {formatPrice(rules.min_order_amount)} or more to earn your first stamp!
            </p>
          ) : (
            <ul className="divide-y divide-ink-100">
              {[...card.stamps].reverse().map((s) => (
                <li key={s.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-xs font-bold tabular-nums text-brand-green-dark">
                      #{s.stamp_number}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-brand-black sm:text-sm">
                        {s.order_number ? `Order ${s.order_number}` : 'Qualifying Order'}
                      </p>
                      <p className="truncate text-[11px] text-ink-500">
                        {s.stamped_at ? formatDate(s.stamped_at) : ''} · {s.source === 'pos_order' ? 'In-store POS' : 'Online order'}
                      </p>
                    </div>
                  </div>
                  {s.order_amount !== null && (
                    <span className="shrink-0 text-xs font-bold tabular-nums text-brand-green-dark sm:text-sm">
                      {formatPrice(s.order_amount)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {pastCards.map((pc) => (
              <div key={pc.id} className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-ink-100 bg-ink-50 px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-mono text-xs font-bold text-brand-black">{pc.card_number}</p>
                  <p className="truncate text-[11px] text-ink-500 tabular-nums">
                    {pc.stamps_count}/{pc.max_stamps} stamps
                    {pc.expires_at ? ` · Exp. ${formatDate(pc.expires_at)}` : ''}
                  </p>
                </div>
                <Badge tone={pc.status === 'completed' ? 'green' : 'muted'} className="shrink-0 capitalize">
                  {pc.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Enlarged Counter QR Pass Modal */}
      <AnimatePresence>
        {qrModalOpen && (
          <motion.div
            key="loyalty-qr-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="loyalty-qr-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setQrModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-brand-black/70 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-4 text-center text-brand-black shadow-2xl sm:rounded-3xl sm:p-6"
            >
              <div className="flex items-center justify-between">
                <p id="loyalty-qr-title" className="font-display text-lg font-bold text-brand-black">
                  Loyalty QR Pass
                </p>
                <button
                  type="button"
                  onClick={() => setQrModalOpen(false)}
                  aria-label="Close QR pass"
                  className="flex size-8 items-center justify-center rounded-full text-ink-500 hover:bg-ink-100"
                >
                  <X className="size-5" />
                </button>
              </div>

              <div className="mx-auto mt-4 inline-flex rounded-3xl border-2 border-brand-green/25 bg-white p-3 shadow-soft">
                {qrLargeUrl || qrDataUrl ? (
                  <img
                    src={qrLargeUrl || qrDataUrl}
                    alt={`Large QR code for loyalty card ${card.card_number}`}
                    className="size-56"
                  />
                ) : (
                  <div className="size-56 animate-pulse rounded-2xl bg-ink-100" />
                )}
              </div>

              <div className="mt-4 flex items-center justify-center gap-2">
                <span className="font-mono text-base font-bold tracking-wider text-brand-green-dark">
                  {card.card_number}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCard()}
                  aria-label="Copy card number"
                  className="inline-flex size-7 items-center justify-center rounded-full bg-leaf-50 text-brand-green-dark hover:bg-leaf-100"
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                </button>
              </div>

              <div className="mt-2 flex justify-center">
                <Badge tone="green">
                  {card.stamps_count} / {card.max_stamps} Stamps
                </Badge>
              </div>

              <p className="mt-3 text-xs text-ink-500">
                Show this QR code to the barista at the POS counter to stamp your card or claim unlocked rewards.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
