import { useState } from 'react';
import {
  Cake,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  Percent,
  Pin,
  Sparkles,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ArbiterPassCard } from '@/components/arbiter-pass/ArbiterPassCard';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Field';
import { Badge, Skeleton } from '@/components/ui/primitives';
import { useApplyArbiterPass, useMyArbiterPass } from '@/lib/customerQueries';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import { ANNOUNCEMENT_CATEGORY_META } from '@/lib/announcements';
import { assetUrl, errorMessage } from '@/lib/api';
import { cn, formatDate, formatPrice } from '@/lib/utils';

export default function ArbiterPassPage() {
  const { data, isLoading } = useMyArbiterPass();
  const applyPass = useApplyArbiterPass();
  const { data: platformStatus } = usePublicPlatformStatus();
  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;

  const [birthdayInput, setBirthdayInput] = useState('');
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');
  const [feedback, setFeedback] = useState<{ tone: 'green' | 'red'; text: string } | null>(null);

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

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await applyPass.mutateAsync(
        !bday.birthday_set && birthdayInput ? { birthday: birthdayInput } : {},
      );
      setFeedback({
        tone: 'green',
        text: 'Application submitted! Our team will review and activate your Arbiter Pass soon.',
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
              Separate from your stamp Loyalty Card — enjoy {config.discount_percent}% off every order (POS &amp; Online), a complimentary drink in your birth month, and exclusive VIP access.
            </p>
          </div>
          <Badge tone={isActive ? 'green' : isPending ? 'light' : 'dark'} className="shrink-0 capitalize">
            {isActive ? 'Active VIP' : isPending ? 'Pending Approval' : pass?.status ?? 'Not Enrolled'}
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
                    Qualification Progress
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
                  ? 'You have met the ₱5,000 spend threshold and can register for your Arbiter Pass!'
                  : `Spend ${formatPrice(spend.remaining)} more in completed orders to qualify for your printable & digital Arbiter Pass.`}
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
                <div>
                  <p className="font-bold">Application under review</p>
                  <p className="mt-0.5 opacity-85">
                    Submitted {pass?.applied_at ? formatDate(pass.applied_at) : 'recently'}. Once approved, your QR pass and physical printable card will be activated for 1 year.
                  </p>
                </div>
              </div>
            ) : (
              spend.qualified && (
                <form onSubmit={(e) => void handleApply(e)} className="space-y-3 rounded-2xl border border-[#d9b15e]/35 bg-white/5 p-4">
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
                    <Crown className="size-4" aria-hidden /> Register for Arbiter Pass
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
