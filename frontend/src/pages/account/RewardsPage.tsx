import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  ExternalLink,
  Gift,
  Sparkles,
  Ticket,
  UtensilsCrossed,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button } from '@/components/ui/Button';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useRedeemReward, useRewards } from '@/lib/customerQueries';
import { errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

const HEX_CLIP = 'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)';

export default function RewardsPage() {
  const { data, isLoading } = useRewards();
  const redeem = useRedeemReward();

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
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
    return () => {
      active = false;
    };
  }, [cardNumber]);

  const handleCopy = async () => {
    if (!cardNumber) return;
    try {
      await navigator.clipboard.writeText(cardNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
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
      <div className="space-y-6">
        <Skeleton className="h-80 rounded-3xl" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  }

  const { card, unclaimed_rewards: unclaimedRewards, rules, past_cards: pastCards } = data;
  const stampsByNumber = new Map(card.stamps.map((s) => [s.stamp_number, s]));

  return (
    <div className="space-y-6">
      <Seo title="Loyalty Card" path="/account/rewards" />

      {/* Digital 10-Stamp Loyalty Card */}
      <div className="overflow-hidden rounded-3xl border-2 border-brand-green-dark bg-white shadow-lift">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-green-dark px-6 py-4 text-white">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/80">
              Arbiter Coffee HUB
            </p>
            <h1 className="font-display text-2xl font-bold leading-tight">10-Stamp Loyalty Card</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="light">
              {card.stamps_count} / {card.max_stamps} Stamps
            </Badge>
            {card.expires_at ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
                  card.is_expiring_soon ? 'bg-amber-300 text-brand-black' : 'bg-white/15 text-white',
                )}
              >
                <Clock className="size-3.5" aria-hidden />
                Valid until {formatDate(card.expires_at)}
                {card.days_remaining !== null ? ` (${card.days_remaining}d left)` : ''}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                <Clock className="size-3.5" aria-hidden />
                6-month validity starts on 1st stamp
              </span>
            )}
          </div>
        </div>

        {/* 2 x 5 Hexagon Stamp Grid */}
        <div className="bg-[radial-gradient(circle_at_top_right,rgba(0,146,69,0.08),transparent_55%)] p-6 sm:p-8">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            {Array.from({ length: card.max_stamps }).map((_, idx) => {
              const num = idx + 1;
              const stamp = stampsByNumber.get(num);
              const isStarter = num === rules.starter_milestone;
              const isCoffee = num === rules.coffee_milestone;
              const filled = Boolean(stamp);

              return (
                <div key={num} className="flex flex-col items-center">
                  <div
                    className={cn(
                      'relative flex aspect-[1/1.08] w-full max-w-[110px] items-center justify-center p-[2.5px] transition-transform',
                      filled ? 'scale-[1.02] bg-brand-green-dark' : isStarter || isCoffee ? 'bg-brand-green' : 'bg-ink-200',
                    )}
                    style={{ clipPath: HEX_CLIP }}
                  >
                    <div
                      className={cn(
                        'flex h-full w-full flex-col items-center justify-center gap-0.5 text-center',
                        filled ? 'bg-brand-green text-white' : 'bg-white text-ink-500',
                      )}
                      style={{ clipPath: HEX_CLIP }}
                    >
                      {filled ? (
                        <>
                          <Check className="size-6 stroke-[2.75]" aria-hidden />
                          <span className="text-[11px] font-bold leading-none">#{num}</span>
                          {stamp?.stamped_at && (
                            <span className="text-[9px] font-medium text-white/90">
                              {new Date(stamp.stamped_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                            </span>
                          )}
                        </>
                      ) : isStarter ? (
                        <>
                          <UtensilsCrossed className="size-5 text-brand-green-dark" aria-hidden />
                          <span className="text-[10px] font-bold uppercase tracking-wide text-brand-green-dark">
                            Starter
                          </span>
                          <span className="text-[10px] text-ink-500">#{num}</span>
                        </>
                      ) : isCoffee ? (
                        <>
                          <Coffee className="size-5 text-brand-green-dark" aria-hidden />
                          <span className="text-[10px] font-bold uppercase leading-tight tracking-wide text-brand-green-dark">
                            Free Coffee
                          </span>
                          <span className="text-[10px] text-ink-500">#{num}</span>
                        </>
                      ) : (
                        <>
                          <span className="font-display text-lg font-bold text-ink-300">{num}</span>
                          <span className="text-[9px] font-medium uppercase tracking-wider text-ink-400">
                            Stamp
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* QR Code + Card No. + Rules Summary */}
          <div className="mt-8 flex flex-col items-center gap-6 border-t border-ink-100 pt-6 sm:flex-row sm:items-start">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="rounded-2xl border-2 border-brand-green-dark/25 bg-white p-2 shadow-soft">
                {qrDataUrl ? (
                  <img src={qrDataUrl} alt={`QR code for loyalty card ${card.card_number}`} className="size-28" />
                ) : (
                  <div className="size-28 animate-pulse rounded-xl bg-ink-100" />
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold tracking-wider text-brand-green-dark">
                  {card.card_number}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex size-6 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-brand-black"
                  aria-label="Copy loyalty card number"
                >
                  {copied ? <Check className="size-3.5 text-brand-green-dark" /> : <Copy className="size-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-sm text-ink-700">
              <p className="font-semibold text-brand-black">Card Rules at a Glance</p>
              <ul className="space-y-1.5 text-xs text-ink-600 sm:text-sm">
                <li>• Earn <strong>1 stamp</strong> per qualifying single receipt of at least <strong>{formatPrice(rules.min_order_amount)}</strong> (max 1 stamp per order).</li>
                <li>• Get <strong>1 complimentary selected Starter</strong> on the <strong>5th stamp</strong>.</li>
                <li>• Get <strong>1 complimentary Coffee of any choice</strong> on the <strong>10th stamp</strong>.</li>
                <li>• Valid for <strong>{rules.validity_months} months</strong> from your 1st stamp. <strong>Dine-in &amp; take-out only</strong> (not applicable for delivery).</li>
                <li>• Show this QR code or Card No. to our barista for walk-in POS orders.</li>
              </ul>
              <a
                href={rules.terms_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-brand-green-dark hover:underline"
              >
                Read full Loyalty Card Terms &amp; Conditions <ExternalLink className="size-3" aria-hidden />
              </a>
            </div>
          </div>
        </div>
      </div>

      {message && (
        <div role="status" className="flex items-center gap-2.5 rounded-2xl border border-brand-green/30 bg-leaf-50 px-4 py-3 text-sm font-medium text-brand-green-dark">
          <CheckCircle2 className="size-5 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Milestone Rewards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {card.milestones.map((m) => (
          <div
            key={m.type}
            className={cn(
              'flex flex-col justify-between rounded-3xl border p-6 shadow-soft',
              m.claimed
                ? 'border-ink-100 bg-ink-50'
                : m.unlocked
                  ? 'border-brand-green bg-leaf-50/70'
                  : 'border-ink-100 bg-white',
            )}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone={m.claimed ? 'muted' : m.unlocked ? 'green' : 'muted'}>
                  {m.stamp_required}th Stamp
                </Badge>
                {m.unlocked && !m.claimed && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-green-dark">
                    <Sparkles className="size-3.5" aria-hidden /> Ready to claim!
                  </span>
                )}
              </div>
              <h2 className="mt-3 font-display text-xl font-bold text-brand-black">{m.title}</h2>
              <p className="mt-1 text-sm text-ink-600">{m.description}</p>
            </div>

            <div className="mt-5">
              {m.claimed ? (
                <div className="flex items-center justify-between rounded-2xl border border-ink-200 bg-white px-4 py-2.5">
                  <span className="text-xs font-semibold text-ink-600">Claimed voucher</span>
                  <span className="font-mono text-sm font-bold text-brand-green-dark">{m.claim_code}</span>
                </div>
              ) : m.unlocked ? (
                <Button
                  size="sm"
                  loading={redeem.isPending}
                  onClick={() => void handleClaim(m.type)}
                  className="w-full"
                >
                  <Gift className="size-4" aria-hidden /> Claim Reward Now
                </Button>
              ) : (
                <p className="text-xs font-medium text-ink-500">
                  {Math.max(0, m.stamp_required - card.stamps_count)} more qualifying stamp
                  {m.stamp_required - card.stamps_count === 1 ? '' : 's'} to unlock.
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Unclaimed Rewards from Prior Cards */}
      {unclaimedRewards.length > 0 && (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-6 shadow-soft">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-brand-black">
            <Ticket className="size-5 text-amber-700" aria-hidden /> Unclaimed Rewards from Previous Card
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {unclaimedRewards.map((r) => (
              <div key={`${r.card_id}-${r.reward_type}`} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-4">
                <div>
                  <p className="text-xs font-mono font-semibold text-ink-500">{r.card_number}</p>
                  <p className="font-semibold text-brand-black">{r.title}</p>
                  {r.expires_at && (
                    <p className="text-xs text-ink-500">Expires {formatDate(r.expires_at)}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  loading={redeem.isPending}
                  onClick={() => void handleClaim(r.reward_type, r.card_id)}
                >
                  Claim
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stamp Activity History */}
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
        <h2 className="font-display text-2xl font-bold text-brand-black">Stamp History</h2>
        {card.stamps.length === 0 ? (
          <p className="mt-3 text-sm text-ink-500">
            No stamps on this card yet. Place a dine-in or take-out order of {formatPrice(rules.min_order_amount)} or more to earn your first stamp!
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-ink-100">
            {[...card.stamps].reverse().map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-full bg-leaf-50 font-bold text-brand-green-dark">
                    #{s.stamp_number}
                  </span>
                  <div>
                    <p className="font-semibold text-brand-black">
                      {s.order_number ? `Order ${s.order_number}` : 'Qualifying Order'}
                    </p>
                    <p className="text-xs text-ink-500">
                      {s.stamped_at ? formatDate(s.stamped_at) : ''} · {s.source === 'pos_order' ? 'In-store POS' : 'Online order'}
                    </p>
                  </div>
                </div>
                {s.order_amount !== null && (
                  <span className="font-semibold text-brand-green-dark">{formatPrice(s.order_amount)}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Past Cards */}
      {pastCards.length > 0 && (
        <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-xl font-bold text-brand-black">Previous Cards</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {pastCards.map((pc) => (
              <div key={pc.id} className="flex items-center justify-between rounded-2xl border border-ink-100 bg-ink-50 px-4 py-3 text-sm">
                <div>
                  <p className="font-mono text-xs font-bold text-brand-black">{pc.card_number}</p>
                  <p className="text-xs text-ink-500">
                    {pc.stamps_count}/{pc.max_stamps} stamps
                    {pc.expires_at ? ` · Exp. ${formatDate(pc.expires_at)}` : ''}
                  </p>
                </div>
                <Badge tone={pc.status === 'completed' ? 'green' : 'muted'}>
                  {pc.status}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
