import { lazy, Suspense, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bike,
  Cake,
  Clock,
  Coffee,
  Crown,
  Gift,
  GraduationCap,
  MapPin,
  Percent,
  Pin,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';
import { Seo } from '@/components/Seo';
import { Button, ButtonLink, buttonClasses } from '@/components/ui/Button';
import { ScrollStrip } from '@/components/ui/ScrollStrip';
import { Badge, EmptyState, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
import { BeanCard, ProductCard } from '@/components/Cards';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { AnnouncementMedia, getAnnouncementImages } from '@/components/AnnouncementMedia';
import { ANNOUNCEMENT_CATEGORY_META, announcementPermalink } from '@/lib/announcements';
import { CoffeeBeltExplorer } from '@/components/coffee-belt/CoffeeBeltExplorer';
import { SocialLinks } from '@/components/SocialLinks';
import { useAuth } from '@/context/AuthContext';
import { usePublicPlatformStatus } from '@/lib/systemQueries';
import {
  useAnnouncements,
  useCoffeeBeans,
  useContactInfo,
  useFeaturedBeans,
  useHomepageRecommendations,
  useOperatingHours,
  useProducts,
  useTodayFeaturedOrigins,
} from '@/lib/queries';
import { DEFAULT_CONTACT, DEFAULT_HOURS, formatAddress, mapsDirectionsUrl } from '@/config/brand';
import { formatTime, summarizeHours } from '@/lib/hours';
import { assetUrl } from '@/lib/api';
import { cn, excerpt, formatDate, formatPrice } from '@/lib/utils';

const LazyArbiterPassCard = lazy(() =>
  import('@/components/arbiter-pass/ArbiterPassCard').then((m) => ({ default: m.ArbiterPassCard })),
);

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-brand-black text-white">
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(0,146,69,0.5),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(0,104,55,0.58),transparent_60%)]" />
        <svg className="absolute inset-0 h-full w-full opacity-[0.05]">
          <defs>
            <pattern id="hero-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M44 0H0v44" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#hero-grid)" />
        </svg>
      </div>

      <div className="container-page grid items-center gap-6 pt-20 pb-16 sm:min-h-svh sm:gap-12 sm:pt-28 sm:pb-24 lg:grid-cols-12 lg:pt-32">
        <div className="min-w-0 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <OpenStatusBadge variant="glass" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-xs sm:px-3 sm:text-xs">
              <Sparkles className="size-3.5 text-emerald-300" aria-hidden />
              Bongabong, Oriental Mindoro
            </span>
          </div>

          <h1 className="mt-3.5 text-3xl leading-[1.08] font-bold sm:mt-6 sm:text-6xl lg:text-7xl">
            Be an <span className="italic text-emerald-400">Arbiter</span> of Coffee.
          </h1>

          <p className="mt-3 max-w-xl text-sm text-white/85 sm:mt-6 sm:text-xl">
            Third-wave single-origin specialty coffee with no artificial syrups, paired with homemade pastries and Japanese-inspired fare in Bongabong. Dine in, take out, or get it delivered.
          </p>

          <div className="mt-5 grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:mt-9 sm:flex sm:gap-3">
            <ButtonLink to="/menu" size="lg" className="px-3.5 sm:px-8">
              Explore the Menu <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink
              to="/visit"
              size="lg"
              variant="outline"
              className="border-white/30 px-3.5 text-white hover:border-white hover:bg-white hover:text-brand-black sm:px-8"
            >
              <MapPin className="size-4" aria-hidden /> Visit Us
            </ButtonLink>
          </div>

          <dl className="mt-6 grid max-w-lg grid-cols-3 gap-3 border-t border-white/10 pt-4 sm:mt-12 sm:gap-6 sm:pt-8">
            {[
              ['6', 'Days a week'],
              ['12h', 'Daily service'],
              ['10', 'Stamp rewards'],
            ].map(([n, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-xl font-bold text-white tabular-nums sm:text-3xl">{n}</dd>
                <dd className="mt-0.5 text-[11px] text-white/80 sm:mt-1 sm:text-sm">{l}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative hidden lg:col-span-5 lg:block">
          <div className="relative mx-auto aspect-4/5 max-w-md">
            <div className="absolute inset-0 rotate-3 rounded-[2.5rem] bg-brand-green/30" />
            <SmartImage
              src="/images/signature-latte.jpg"
              alt="Arbiter Coffee Cold Drip signature coffee"
              label="Signature Latte"
              className="absolute inset-0 h-full w-full rounded-[2.5rem] shadow-2xl"
            />
            <div className="absolute -bottom-6 -left-8 flex items-center gap-3 rounded-2xl bg-white p-4 text-brand-black shadow-lift">
              <span className="flex size-11 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                <Truck className="size-5" />
              </span>
              <div>
                <p className="text-sm font-bold">Delivery available</p>
                <p className="text-xs text-ink-500">Around Bongabong</p>
              </div>
            </div>
            <div className="absolute -top-5 -right-5 flex items-center gap-2 rounded-2xl bg-brand-green-dark px-4 py-3 shadow-lift ring-1 ring-white/15">
              <Sparkles className="size-4 text-emerald-300" />
              <span className="text-sm font-semibold">Freshly brewed</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ServiceModes() {
  const modes = [
    { Icon: Store, title: 'Dine in', text: 'Settle into a cozy corner with great conversation and a dialed-in shot.', to: '/visit' },
    { Icon: ShoppingBag, title: 'Take out', text: 'Order ahead and skip the line — ready when you arrive.', to: '/menu' },
    { Icon: Bike, title: 'Delivery', text: 'Craving coffee at home? Delivered around Bongabong, hot or iced.', to: '/menu' },
  ];
  return (
    <section className="relative z-10 -mt-8 sm:-mt-12">
      <div className="container-page">
        <h2 className="sr-only">How to order</h2>
        <div className="grid gap-1.5 rounded-2xl bg-white p-2.5 shadow-lift ring-1 ring-ink-100 sm:gap-4 sm:rounded-3xl sm:p-6 md:grid-cols-3">
          {modes.map(({ Icon, title, text, to }) => (
            <Link
              key={title}
              to={to}
              className="group flex gap-2.5 rounded-xl p-2.5 transition-colors hover:bg-leaf-50 sm:gap-4 sm:rounded-2xl sm:p-4"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white sm:size-12 sm:rounded-2xl">
                <Icon className="size-4.5 sm:size-5" aria-hidden />
              </span>
              <div>
                <h3 className="flex items-center gap-1.5 font-sans text-sm font-bold text-brand-black group-hover:text-brand-green-dark sm:text-base">
                  {title}
                  <ArrowRight
                    className="size-3.5 text-ink-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-green-dark"
                    aria-hidden
                  />
                </h3>
                <p className="mt-0.5 text-xs leading-snug text-ink-500 sm:mt-1 sm:text-sm sm:leading-relaxed">{text}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function LoyaltyBanner() {
  const { data: platformStatus } = usePublicPlatformStatus();
  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;

  const scrollToArbiterPass = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    document.getElementById('arbiter-pass')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-brand-green/25 bg-linear-to-r from-leaf-50 via-white to-leaf-50 p-3.5 shadow-soft sm:rounded-3xl sm:p-8">
      <div className="flex flex-col justify-between gap-3 sm:gap-5 md:flex-row md:items-center">
        <div className="flex items-start gap-3 sm:gap-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-green-dark text-white shadow-soft sm:size-14 sm:rounded-2xl">
            <Gift className="size-5 sm:size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="green">
                <Award className="size-3" aria-hidden /> Digital Loyalty Card
              </Badge>
              <span className="text-xs font-semibold text-ink-500">₱600+ = 1 Stamp</span>
              {vipEnabled && (
                <a
                  href="#arbiter-pass"
                  onClick={scrollToArbiterPass}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#d9b15e]/45 bg-[#101813] px-2.5 py-1 text-[11px] font-semibold text-[#f3dca4] transition-colors hover:bg-[#192820]"
                >
                  <Crown className="size-3 text-[#e6c884]" aria-hidden />
                  Looking for VIP? Explore Arbiter Pass
                  <ArrowRight className="size-3" aria-hidden />
                </a>
              )}
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-brand-black sm:text-2xl">
              Sip, collect 10 stamps, unlock free treats.
            </h2>
            <p className="mt-1 text-xs text-ink-600 sm:text-sm">
              Earn a free <strong>Japanese Snack (Starter)</strong> on your 5th stamp and a free <strong>Coffee</strong> on your 10th — tracked automatically in your account.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2.5">
          <ButtonLink to="/account/rewards" size="md">
            View Loyalty Card <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
          <ButtonLink to="/loyalty-terms" variant="outline" size="md">
            Card Terms
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

function ArbiterPassShowcase() {
  const { data: platformStatus } = usePublicPlatformStatus();
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { isAuthenticated, user, openAuthModal } = useAuth();
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');

  const vipEnabled = platformStatus?.switches.arbiter_pass_enabled ?? true;
  if (!vipEnabled) return null;

  const cfg = contact.arbiter_pass ?? DEFAULT_CONTACT.arbiter_pass!;
  const spendThreshold = Number(cfg.spend_threshold ?? 5000);
  const discountPercent = Number(cfg.discount_percent ?? 5);
  const validityMonths = Number(cfg.validity_months ?? 12);

  const thresholdLabel =
    spendThreshold % 1 === 0
      ? `₱${spendThreshold.toLocaleString('en-PH')}`
      : formatPrice(spendThreshold);
  const validityLabel = validityMonths === 12 ? '1 year' : `${validityMonths} months`;
  const isActiveVip = Boolean(user?.vip?.is_active);

  const perks = [
    {
      Icon: Percent,
      title: `${discountPercent}% Off Every Order`,
      text: 'Automatic online & via QR scan at POS.',
    },
    {
      Icon: Cake,
      title: 'Free Birth-Month Drink',
      text: '1 complimentary drink during your birth month.',
    },
    {
      Icon: QrCode,
      title: 'Digital & Printable Card',
      text: 'Early coffee releases, events & scannable QR.',
    },
  ];

  return (
    <div
      id="arbiter-pass"
      className="relative scroll-mt-24 overflow-hidden rounded-2xl border border-[#d9b15e]/30 bg-linear-to-br from-[#0e1410] via-[#131d16] to-[#0a2315] p-4 text-white shadow-lift sm:rounded-4xl sm:p-7 lg:p-9"
    >
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-brand-green/25 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-[#d9b15e]/15 blur-3xl"
          />

          <div className="relative grid items-center gap-5 lg:grid-cols-12 lg:gap-8">
            <div className="min-w-0 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-[0.2em] text-[#e6c884] uppercase">
                  <Crown className="size-3.5 text-[#e6c884]" aria-hidden />
                  VIP Membership
                </p>
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1',
                    isActiveVip
                      ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/35'
                      : 'bg-white/8 text-white/75 ring-white/15',
                  )}
                >
                  {isActiveVip ? 'Active VIP Member' : 'Separate from Stamp Loyalty Card'}
                </span>
              </div>

              <h2 className="mt-3 font-display text-2xl font-bold leading-tight text-white sm:text-4xl">
                Unlock the <span className="italic text-[#e6c884]">Arbiter Pass</span>.
              </h2>

              <p className="mt-2.5 max-w-2xl text-xs leading-relaxed text-white/80 sm:text-base">
                Our VIP membership for Arbiter regulars — qualify automatically once you reach{' '}
                <strong className="text-white">{thresholdLabel}</strong> in completed orders, valid
                for <strong className="text-white">{validityLabel}</strong> with both a digital
                &amp; printable QR card.
              </p>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
                {perks.map(({ Icon, title, text }) => (
                  <div
                    key={title}
                    className="rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xs sm:p-3.5"
                  >
                    <span className="flex size-8 items-center justify-center rounded-xl bg-[#d9b15e]/15 text-[#e6c884] ring-1 ring-[#d9b15e]/30">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <h3 className="mt-2.5 font-sans text-xs font-bold text-white sm:text-sm">
                      {title}
                    </h3>
                    <p className="mt-0.5 text-[11px] leading-snug text-white/70 sm:text-xs">
                      {text}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {isActiveVip ? (
                  <>
                    <ButtonLink
                      to="/account/arbiter-pass"
                      size="lg"
                      className="max-w-full bg-[#d9b15e] text-[#0e1410] hover:bg-[#e6c884]"
                    >
                      Open My Arbiter Pass <ArrowRight className="size-4" aria-hidden />
                    </ButtonLink>
                    {user?.vip?.pass_number && (
                      <span className="inline-flex items-center rounded-full border border-[#d9b15e]/35 bg-[#d9b15e]/10 px-3 py-1.5 font-mono text-xs font-semibold text-[#f3dca4]">
                        Pass: {user.vip.pass_number}
                      </span>
                    )}
                  </>
                ) : isAuthenticated ? (
                  <>
                    <ButtonLink
                      to="/account/arbiter-pass"
                      size="lg"
                      className="bg-[#d9b15e] text-[#0e1410] hover:bg-[#e6c884]"
                    >
                      Check Your VIP Progress <ArrowRight className="size-4" aria-hidden />
                    </ButtonLink>
                    <ButtonLink
                      to="/menu"
                      size="lg"
                      variant="outline"
                      className="border-white/25 text-white hover:border-white hover:bg-white hover:text-brand-black"
                    >
                      Order to Earn Spend
                    </ButtonLink>
                  </>
                ) : (
                  <>
                    <Button
                      size="lg"
                      className="bg-[#d9b15e] text-[#0e1410] hover:bg-[#e6c884]"
                      onClick={() => openAuthModal('login', '/account/arbiter-pass')}
                    >
                      Sign In to Track Progress <ArrowRight className="size-4" aria-hidden />
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      className="border-white/25 text-white hover:border-white hover:bg-white hover:text-brand-black"
                      onClick={() => openAuthModal('register', '/account/arbiter-pass')}
                    >
                      Create Account
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="min-w-0 lg:col-span-4">
              <div className="relative mx-auto max-w-44 sm:max-w-50">
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rotate-2 rounded-2xl border border-[#d9b15e]/25 bg-[#0a140e]/80"
                />
                <div className="relative">
                  <Suspense
                    fallback={
                      <Skeleton className="aspect-[713/1091] w-full rounded-2xl bg-white/10" />
                    }
                  >
                    <LazyArbiterPassCard
                      side={cardSide}
                      passNumber={
                        isActiveVip && user?.vip?.pass_number
                          ? user.vip.pass_number
                          : 'ARB-PASS-VIP2026'
                      }
                      cardNumber={
                        isActiveVip && user?.vip?.card_number
                          ? user.vip.card_number
                          : 'ARB 2026 1231 0001'
                      }
                      memberName={isActiveVip && user?.name ? user.name : 'Arbiter VIP Member'}
                      expiresAt={isActiveVip ? user?.vip?.expires_at : null}
                      discountPercent={discountPercent}
                    />
                  </Suspense>
                </div>
              </div>

              <div className="mt-3 flex flex-col items-center gap-2">
                <div
                  className="inline-flex rounded-full border border-white/15 bg-white/5 p-1"
                  role="tablist"
                  aria-label="Arbiter Pass card preview side"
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
                  {isActiveVip
                    ? 'Your active VIP pass · Scan at POS'
                    : 'Sample card preview · Digital & printable QR'}
                </p>
              </div>
            </div>
          </div>
        </div>
  );
}

function RewardsAndMembership() {
  return (
    <section className="section">
      <div className="container-page space-y-4 sm:space-y-6">
        <LoyaltyBanner />
        <ArbiterPassShowcase />
      </div>
    </section>
  );
}

function SignatureMenu() {
  const recs = useHomepageRecommendations();
  const fallback = useProducts();
  const items = (recs.data?.products.length ? recs.data.products : fallback.data ?? []).slice(0, 8);
  const loading = recs.isLoading && fallback.isLoading;

  return (
    <section className="section">
      <div className="container-page">
        <SectionHeading
          eyebrow="Crowd favorites"
          title="From our bar to your table"
          description="The drinks and bites our regulars keep coming back for."
          action={
            <ButtonLink to="/menu" variant="outline">
              View full menu <ArrowRight className="size-4" />
            </ButtonLink>
          }
        />
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="aspect-3/4 rounded-3xl" />
            ))}
          </div>
        ) : items.length ? (
          <div className="no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-3 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {items.map((p) => (
              <div
                key={p.id}
                className="w-[70vw] max-w-xs shrink-0 snap-start sm:w-auto sm:max-w-none"
              >
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Coffee className="size-6" />}
            title="Our menu is brewing"
            description="Check back soon — or drop by the shop to see today's offerings."
          />
        )}
      </div>
    </section>
  );
}

function FeaturedBeans() {
  const { data: todayData, isLoading: loadingToday } = useTodayFeaturedOrigins();
  const { data: fallbackBeans = [], isLoading: loadingFallback } = useFeaturedBeans();
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const dailyOrigins = (todayData?.origins ?? []).filter((o) => Boolean(o.coffee_bean));
  const isLoading = loadingToday && loadingFallback;

  if (!isLoading && dailyOrigins.length === 0 && fallbackBeans.length === 0) return null;

  const scrollToOrigin = (idx: number) => {
    setActiveIndex(idx);
    const el = cardRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  };

  const handleCarouselScroll = () => {
    const container = carouselRef.current;
    if (!container) return;
    const center = container.scrollLeft + container.clientWidth / 2;
    let closest = 0;
    let minDist = Number.POSITIVE_INFINITY;
    cardRefs.current.forEach((el, idx) => {
      if (!el) return;
      const elCenter = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(center - elCenter);
      if (dist < minDist) {
        minDist = dist;
        closest = idx;
      }
    });
    if (closest !== activeIndex) setActiveIndex(closest);
  };

  if (dailyOrigins.length > 0) {
    const count = dailyOrigins.length;
    const anyServingNow = dailyOrigins.some((o) => o.is_serving_now);
    const hours = todayData?.operating_hours;
    const hoursLabel =
      hours?.is_open && hours.open && hours.close
        ? `${formatTime(hours.open)} – ${formatTime(hours.close)}`
        : null;

    const eyebrow = count === 1 ? "Today's Origin" : "Today's Origins";
    const title = count === 2 ? 'Two origins brewing today' : 'Brewing on bar today';
    const description =
      count === 1
        ? "Freshly dialed in for today's operating hours — explore the coffee bean origin available at the bar today."
        : `Freshly dialed in for today's operating hours — explore the ${count} coffee bean origins available at the bar today.`;

    return (
      <section className="section bg-ink-50 pb-8 sm:pb-12">
        <div className="container-page">
          <SectionHeading
            eyebrow={eyebrow}
            title={title}
            description={description}
            action={
              <ButtonLink to="/beans" variant="outline">
                All origins <ArrowRight className="size-4" />
              </ButtonLink>
            }
          />

          <div
            className={cn(
              'mb-4 flex flex-wrap items-center gap-2 sm:mb-5',
              count === 1 && 'md:mx-auto md:max-w-4xl md:justify-center',
              count === 2 && 'md:mx-auto md:max-w-5xl md:justify-center',
            )}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-black shadow-xs ring-1 ring-ink-100">
              <span
                className={
                  anyServingNow
                    ? 'size-2 animate-pulse rounded-full bg-brand-green'
                    : 'size-2 rounded-full bg-ink-400'
                }
                aria-hidden
              />
              {anyServingNow ? 'Serving Now' : 'Serving Today'}
              {hoursLabel && <span className="font-normal text-ink-500">· {hoursLabel}</span>}
            </span>
            {count > 1 && (
              <Badge tone="green" className="py-1.5 text-xs">
                {count} Origins Available
              </Badge>
            )}
          </div>

          {count === 1 ? (
            <div className="mx-auto max-w-4xl">
              {(() => {
                const origin = dailyOrigins[0];
                const windowLabel =
                  origin.effective_start_time && origin.effective_end_time
                    ? `${formatTime(origin.effective_start_time)} – ${formatTime(origin.effective_end_time)}`
                    : hoursLabel;
                return (
                  <BeanCard
                    bean={origin.coffee_bean!}
                    badgeText={origin.is_serving_now ? 'Serving Now' : 'Serving Today'}
                    badgeTone={origin.is_serving_now ? 'green' : 'dark'}
                    servingWindow={windowLabel}
                    promotionText={origin.promotion_text}
                    specialNotes={origin.special_notes}
                    horizontal
                  />
                );
              })()}
            </div>
          ) : (
            <>
              {/* Mobile Origin Quick-Switcher */}
              <div className="mb-3 md:hidden">
                <ScrollStrip fadeFrom="ink-50" contentClassName="gap-2 pb-1">
                  {dailyOrigins.map((origin, idx) => {
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={origin.id}
                        type="button"
                        onClick={() => scrollToOrigin(idx)}
                        className={cn(
                          'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                          active
                            ? 'border-brand-green-dark bg-brand-green-dark text-white shadow-xs'
                            : 'border-ink-200 bg-white text-ink-700 hover:bg-leaf-50',
                        )}
                      >
                        <span className={cn('text-[11px] tabular-nums', active ? 'text-emerald-200' : 'text-ink-400')}>
                          {idx + 1}
                        </span>
                        <span className="truncate">{origin.coffee_bean!.name}</span>
                      </button>
                    );
                  })}
                </ScrollStrip>
              </div>

              {/* Mobile Snap Carousel / Desktop Balanced Grid */}
              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                className={cn(
                  'no-scrollbar -mx-3 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-3 pb-2 sm:-mx-6 sm:px-6 md:grid md:gap-6 md:overflow-visible md:px-0',
                  count === 2
                    ? 'md:mx-auto md:max-w-5xl md:grid-cols-2'
                    : 'md:mx-0 md:grid-cols-2 lg:grid-cols-3',
                )}
              >
                {dailyOrigins.map((origin, idx) => {
                  const windowLabel =
                    origin.effective_start_time && origin.effective_end_time
                      ? `${formatTime(origin.effective_start_time)} – ${formatTime(origin.effective_end_time)}`
                      : hoursLabel;
                  return (
                    <div
                      key={origin.id}
                      ref={(el) => {
                        cardRefs.current[idx] = el;
                      }}
                      className="w-[84vw] max-w-sm shrink-0 snap-center md:w-auto md:max-w-none"
                    >
                      <BeanCard
                        bean={origin.coffee_bean!}
                        badgeText={origin.is_serving_now ? 'Serving Now' : 'Serving Today'}
                        badgeTone={origin.is_serving_now ? 'green' : 'dark'}
                        servingWindow={windowLabel}
                        promotionText={origin.promotion_text}
                        specialNotes={origin.special_notes}
                      />
                    </div>
                  );
                })}
              </div>

              {/* Mobile Carousel Dots */}
              <div className="mt-3 flex items-center justify-center gap-2 md:hidden" aria-label="Slide pagination">
                {dailyOrigins.map((origin, idx) => (
                  <button
                    key={origin.id}
                    type="button"
                    aria-label={`Show ${origin.coffee_bean!.name}`}
                    aria-current={idx === activeIndex}
                    onClick={() => scrollToOrigin(idx)}
                    className={cn(
                      'h-2 rounded-full transition-all',
                      idx === activeIndex ? 'w-6 bg-brand-green-dark' : 'w-2 bg-ink-300',
                    )}
                  />
                ))}
                <span className="ml-1 text-[11px] font-semibold text-ink-500 tabular-nums">
                  {activeIndex + 1} / {count}
                </span>
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="section bg-ink-50 pb-8 sm:pb-12">
      <div className="container-page">
        <SectionHeading
          eyebrow="Origins"
          title="Beans with a story"
          description="Every cup starts with carefully selected beans. Meet the origins we're brewing right now."
          action={
            <ButtonLink to="/beans" variant="outline">
              All origins <ArrowRight className="size-4" />
            </ButtonLink>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-96 rounded-3xl" />)
            : fallbackBeans.slice(0, 3).map((b) => <BeanCard key={b.id} bean={b} />)}
        </div>
      </div>
    </section>
  );
}

function Story() {
  return (
    <section className="section overflow-hidden">
      <div className="container-page grid items-center gap-6 lg:grid-cols-2 lg:gap-20">
        <div className="relative pb-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <SmartImage
              src="/images/our-baristas.jpg"
              alt="Arbiter Coffee barista pouring specialty coffee"
              label="Our baristas"
              className="aspect-3/4 w-full rounded-3xl object-top shadow-soft"
            />
            <SmartImage
              src="/images/our-beans.jpg"
              alt="Arbiter Coffee siphon brewed single-origin coffee"
              kind="bean"
              label="Our beans"
              className="mt-8 aspect-3/4 w-full rounded-3xl shadow-soft sm:mt-12"
            />
          </div>
          <div className="absolute bottom-0 left-1/2 flex w-[calc(100%-2rem)] max-w-xs -translate-x-1/2 items-center gap-3 rounded-2xl bg-brand-black px-4 py-3.5 text-white shadow-lift sm:px-5 sm:py-4">
            <GraduationCap className="size-6 shrink-0 text-emerald-300" />
            <p className="text-sm">
              <strong className="block">Barista training</strong>
              <span className="text-xs text-white/80">Now accepting students</span>
            </p>
          </div>
        </div>

        <div>
          <p className="eyebrow mb-3">Our story · Est. 2023</p>
          <h2 className="text-3xl font-bold sm:text-4xl lg:text-5xl">
            A local café with specialty standards.
          </h2>
          <p className="mt-5 text-base text-ink-500 sm:mt-6 sm:text-lg">
            Born from Café Molecules in 2022 and officially opened in Bongabong in April 2023, Arbiter brings SCA 80+ third-wave coffee with no artificial syrups — paired with homemade pastries and Japanese-inspired fare.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">
              <Award className="size-3" aria-hidden /> World Class Philippines 2023
            </Badge>
            <Badge tone="muted" className="bg-amber-50 text-amber-800 ring-amber-200">
              <Award className="size-3" aria-hidden /> Q Asia Quality Excellence 2023–2024
            </Badge>
          </div>
          <ul className="mt-6 space-y-3.5 sm:mt-7 sm:space-y-4">
            {[
              'No artificial flavorings or syrups — pure origin notes',
              'Japanese Snacks, rice bowls, noodles & homemade pastries',
              'Barista training & Arbiter Express event catering',
            ].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-green text-white">
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="m3.5 8.5 3 3 6-7" />
                  </svg>
                </span>
                <span className="text-sm font-medium sm:text-base">{t}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col gap-3 sm:mt-10 sm:flex-row">
            <ButtonLink to="/about">Read our story</ButtonLink>
            <ButtonLink to="/inquiries" variant="ghost">
              Training & events <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

function LatestNews() {
  const { data = [] } = useAnnouncements(3);
  if (data.length === 0) return null;
  return (
    <section className="section bg-ink-50">
      <div className="container-page">
        <SectionHeading
          eyebrow="What's brewing"
          title="News & promos"
          action={
            <ButtonLink to="/news" variant="outline">
              All updates
            </ButtonLink>
          }
        />
        <div className="grid gap-3 sm:gap-6 md:grid-cols-3">
          {data.map((a) => {
            const imgs = getAnnouncementImages(a)
              .map((u) => assetUrl(u))
              .filter((u): u is string => Boolean(u));
            const meta = ANNOUNCEMENT_CATEGORY_META[a.category] ?? ANNOUNCEMENT_CATEGORY_META.update;
            return (
              <article
                key={a.id}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition-all hover:-translate-y-1 hover:border-brand-green/30 hover:shadow-lift sm:rounded-3xl"
              >
                <Link to={announcementPermalink(a.id)} className="flex h-full flex-col">
                  {imgs.length > 0 ? (
                    <AnnouncementMedia
                      images={imgs}
                      layout={a.layout ?? 'classic'}
                      alt={a.title}
                      compact
                    />
                  ) : (
                    <div className={cn('h-1.5 w-full shrink-0', meta.accentBarClass)} aria-hidden />
                  )}
                  <div className="flex flex-1 flex-col p-3.5 sm:p-5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
                      {a.is_pinned && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <Pin className="size-2.5 fill-amber-600 text-amber-700" aria-hidden />
                          Pinned
                        </span>
                      )}
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset sm:text-[11px]',
                          meta.badgeClass,
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="text-ink-500">{formatDate(a.published_at ?? a.created_at)}</span>
                    </div>
                    <h3 className="mt-2 line-clamp-2 font-display text-base font-bold text-brand-black group-hover:text-brand-green-dark sm:mt-3 sm:text-xl">
                      {a.title}
                    </h3>
                    <p
                      className={cn(
                        'mt-1.5 flex-1 text-xs text-ink-500 sm:mt-2 sm:text-sm',
                        imgs.length > 0 ? 'line-clamp-2' : 'line-clamp-4',
                      )}
                    >
                      {excerpt(a.content, imgs.length > 0 ? 120 : 200)}
                    </p>
                  </div>
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function VisitCta() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  return (
    <section className="section pt-0">
      <div className="container-page">
        <div className="relative overflow-hidden rounded-2xl bg-linear-to-br from-brand-green-dark via-[#0a4a27] to-brand-black text-white sm:rounded-4xl">
          <div aria-hidden className="absolute -top-20 -right-20 size-80 rounded-full bg-brand-green opacity-40 blur-3xl" />
          <div className="relative grid gap-5 p-4 sm:gap-10 sm:p-12 lg:grid-cols-2 lg:p-16">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85 sm:text-xs">Come say hi</p>
              <h2 className="mt-2 text-2xl font-bold sm:mt-3 sm:text-4xl lg:text-5xl">
                Your next favorite cup is waiting.
              </h2>
              <div className="mt-4 space-y-2.5 sm:mt-8 sm:space-y-5">
                <p className="flex gap-2.5 text-xs sm:gap-3 sm:text-base">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-300 sm:size-5" />
                  <span className="text-white/85">{formatAddress(contact.address)}</span>
                </p>
                {summarizeHours(hours).map((r) => (
                  <p key={r.days} className="flex gap-2.5 text-xs sm:gap-3 sm:text-base">
                    <Clock className="mt-0.5 size-4 shrink-0 text-emerald-300 sm:size-5" />
                    <span>
                      <strong>{r.days}:</strong> <span className="text-white/85">{r.time}</span>
                    </span>
                  </p>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2 sm:mt-10 sm:flex sm:flex-wrap sm:gap-3">
                <a
                  href={mapsDirectionsUrl(contact.map_coordinates)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses('light', 'lg', 'px-3.5 sm:px-8')}
                >
                  Get directions <ArrowRight className="size-4" />
                </a>
                <Link
                  to="/contact"
                  className={buttonClasses(
                    'outline',
                    'lg',
                    'border-white/40 px-3.5 text-white hover:border-white hover:bg-white hover:text-brand-green-dark sm:px-8',
                  )}
                >
                  Contact us
                </Link>
              </div>
            </div>
            <div className="min-w-0 flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-brand-black/25 p-4 backdrop-blur sm:gap-8 sm:rounded-3xl sm:p-8">
              <div>
                <h3 className="font-display text-lg font-bold sm:text-2xl">Follow the brew</h3>
                <p className="mt-1.5 text-xs text-white/85 sm:mt-2 sm:text-base">
                  New drinks, promos and behind-the-bar moments — follow @arbitercoffee.ph.
                </p>
              </div>
              <SocialLinks social={contact.social_media} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CoffeeBeltTeaser() {
  const { data: beans = [] } = useCoffeeBeans();
  const { data: todayData } = useTodayFeaturedOrigins();

  if (beans.length === 0) return null;

  const todayIds = new Set<number>();
  for (const o of todayData?.origins ?? []) {
    if (o.coffee_bean?.id) todayIds.add(o.coffee_bean.id);
  }

  return (
    <section className="bg-ink-50 pb-12 sm:pb-20">
      <div className="container-page">
        <CoffeeBeltExplorer
          mode="teaser"
          beans={beans}
          todayBeanIds={todayIds}
        />
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Seo
        description="Arbiter Coffee Shop — specialty coffee in Bongabong, Oriental Mindoro. Dine in, take out, or get delivery. Open Tuesday to Sunday, 9AM to 9PM."
        path="/"
      />
      <Hero />
      <ServiceModes />
      <SignatureMenu />
      <FeaturedBeans />
      <CoffeeBeltTeaser />
      <RewardsAndMembership />
      <LatestNews />
      <Story />
      <VisitCta />
    </>
  );
}
