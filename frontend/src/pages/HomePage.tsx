import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Bike, Clock, Coffee, GraduationCap, MapPin, ShoppingBag, Sparkles, Store, Truck } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ButtonLink, buttonClasses } from '@/components/ui/Button';
import { Badge, EmptyState, SectionHeading, Skeleton, SmartImage } from '@/components/ui/primitives';
import { BeanCard, ProductCard } from '@/components/Cards';
import { OpenStatusBadge } from '@/components/OpenStatus';
import { SocialLinks } from '@/components/SocialLinks';
import { useAnnouncements, useContactInfo, useFeaturedBeans, useHomepageRecommendations, useOperatingHours, useProducts } from '@/lib/queries';
import { DEFAULT_CONTACT, DEFAULT_HOURS, formatAddress, mapsDirectionsUrl } from '@/config/brand';
import { summarizeHours } from '@/lib/hours';
import { assetUrl } from '@/lib/api';
import { excerpt, formatDate } from '@/lib/utils';

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.5, ease: 'easeOut' },
} as const;

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-brand-black text-white">
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(0,146,69,0.45),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(0,104,55,0.55),transparent_60%)]" />
        <svg className="absolute inset-0 h-full w-full opacity-[0.05]">
          <defs>
            <pattern id="hero-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M44 0H0v44" fill="none" stroke="white" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#hero-grid)" />
        </svg>
      </div>

      <div className="container-page grid min-h-svh items-center gap-12 pt-28 pb-24 lg:grid-cols-12 lg:pt-32">
        <div className="lg:col-span-7">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <OpenStatusBadge variant="glass" />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="mt-6 text-5xl leading-[1.05] font-bold sm:text-6xl lg:text-7xl"
          >
            Coffee worth <span className="italic text-brand-green">judging</span> for.
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.2 }} className="mt-6 max-w-xl text-lg text-white/70 sm:text-xl">
            Hand-crafted espresso, single-origin brews and good food in the heart of Bongabong, Oriental Mindoro. Dine in, take out, or have it delivered to your door.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.3 }} className="mt-9 flex flex-col gap-3 sm:flex-row">
            <ButtonLink to="/menu" size="lg">
              Explore the Menu <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink to="/visit" size="lg" variant="outline" className="border-white/30 text-white hover:border-white hover:bg-white hover:text-brand-black">
              <MapPin className="size-4" aria-hidden /> Visit Us
            </ButtonLink>
          </motion.div>
          <motion.dl initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-12 grid max-w-lg grid-cols-3 gap-6 border-t border-white/10 pt-8">
            {[
              ['6', 'Days a week'],
              ['12h', 'Daily service'],
              ['3', 'Ways to enjoy'],
            ].map(([n, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-3xl font-bold text-white">{n}</dd>
                <dd className="mt-1 text-sm text-white/55">{l}</dd>
              </div>
            ))}
          </motion.dl>
        </div>

        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.2 }} className="relative hidden lg:col-span-5 lg:block">
          <div className="relative mx-auto aspect-4/5 max-w-md">
            <div className="absolute inset-0 rotate-3 rounded-[2.5rem] bg-brand-green/30" />
            <SmartImage alt="Signature Arbiter latte (photo coming soon)" label="Signature Latte" className="absolute inset-0 rounded-[2.5rem] shadow-2xl" />
            <div className="absolute -bottom-6 -left-8 flex items-center gap-3 rounded-2xl bg-white p-4 text-brand-black shadow-lift">
              <span className="flex size-11 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark"><Truck className="size-5" /></span>
              <div>
                <p className="text-sm font-bold">Delivery available</p>
                <p className="text-xs text-ink-500">Around Bongabong</p>
              </div>
            </div>
            <div className="absolute -top-5 -right-5 flex items-center gap-2 rounded-2xl bg-brand-green-dark px-4 py-3 shadow-lift">
              <Sparkles className="size-4" /> <span className="text-sm font-semibold">Freshly brewed</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function ServiceModes() {
  const modes = [
    { Icon: Store, title: 'Dine in', text: 'Settle into a cozy corner with free-flowing conversation and a perfectly pulled shot.' },
    { Icon: ShoppingBag, title: 'Take out', text: 'Order ahead and skip the line — your drink will be ready when you arrive.' },
    { Icon: Bike, title: 'Delivery', text: 'Craving coffee at home? We deliver around Bongabong, hot or iced.' },
  ];
  return (
    <section className="relative z-10 -mt-12">
      <div className="container-page">
        <div className="grid gap-4 rounded-3xl bg-white p-4 shadow-lift ring-1 ring-ink-100 sm:p-6 md:grid-cols-3">
          {modes.map(({ Icon, title, text }) => (
            <div key={title} className="flex gap-4 rounded-2xl p-4 transition-colors hover:bg-leaf-50">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-green-dark text-white"><Icon className="size-5" aria-hidden /></span>
              <div>
                <h3 className="font-sans text-base font-bold">{title}</h3>
                <p className="mt-1 text-sm text-ink-500">{text}</p>
              </div>
            </div>
          ))}
        </div>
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
          action={<ButtonLink to="/menu" variant="outline">View full menu <ArrowRight className="size-4" /></ButtonLink>}
        />
        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="aspect-3/4 rounded-3xl" />)}
          </div>
        ) : items.length ? (
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {items.map((p, i) => (
              <motion.div key={p.id} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.05 }} className="w-[75vw] max-w-xs shrink-0 snap-start sm:w-auto sm:max-w-none">
                <ProductCard product={p} />
              </motion.div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Coffee className="size-6" />} title="Our menu is brewing" description="Check back soon — or drop by the shop to see today's offerings." />
        )}
      </div>
    </section>
  );
}

function FeaturedBeans() {
  const { data = [], isLoading } = useFeaturedBeans();
  if (!isLoading && data.length === 0) return null;
  return (
    <section className="section bg-ink-50">
      <div className="container-page">
        <SectionHeading
          eyebrow="Origins"
          title="Beans with a story"
          description="Every cup starts with carefully selected beans. Meet the origins we're brewing right now."
          action={<ButtonLink to="/beans" variant="outline">All origins <ArrowRight className="size-4" /></ButtonLink>}
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-96 rounded-3xl" />)
            : data.slice(0, 3).map((b) => (
                <motion.div key={b.id} {...fadeUp}><BeanCard bean={b} /></motion.div>
              ))}
        </div>
      </div>
    </section>
  );
}

function Story() {
  return (
    <section className="section overflow-hidden">
      <div className="container-page grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <motion.div {...fadeUp} className="relative">
          <div className="grid grid-cols-2 gap-4">
            <SmartImage alt="Barista at work (photo coming soon)" label="Our baristas" className="aspect-3/4 rounded-3xl" />
            <SmartImage alt="Coffee beans (photo coming soon)" kind="bean" label="Our beans" className="mt-12 aspect-3/4 rounded-3xl" />
          </div>
          <div className="absolute -bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-brand-black px-5 py-4 text-white shadow-lift">
            <GraduationCap className="size-6 text-brand-green" />
            <p className="text-sm"><strong className="block">Barista training</strong><span className="text-white/60">Now accepting students</span></p>
          </div>
        </motion.div>
        <motion.div {...fadeUp}>
          <p className="eyebrow mb-3">Our story</p>
          <h2 className="text-3xl font-bold sm:text-4xl lg:text-5xl">A local café with specialty standards.</h2>
          <p className="mt-6 text-lg text-ink-500">
            Arbiter started with a simple belief: great coffee shouldn't require a trip to the city. We source thoughtfully, dial in every shot, and treat each cup like it's being judged — because to us, it is.
          </p>
          <ul className="mt-8 space-y-4">
            {['Carefully sourced, freshly roasted beans', 'Skilled baristas trained in-house', 'Event catering with Arbiter Express'].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex size-6 items-center justify-center rounded-full bg-brand-green text-white">
                  <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="m3.5 8.5 3 3 6-7" /></svg>
                </span>
                <span className="font-medium">{t}</span>
              </li>
            ))}
          </ul>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink to="/about">Read our story</ButtonLink>
            <ButtonLink to="/inquiries" variant="ghost">Training & events <ArrowRight className="size-4" /></ButtonLink>
          </div>
        </motion.div>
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
        <SectionHeading eyebrow="What's brewing" title="News & promos" action={<ButtonLink to="/news" variant="outline">All updates</ButtonLink>} />
        <div className="grid gap-6 md:grid-cols-3">
          {data.map((a) => (
            <motion.article key={a.id} {...fadeUp} className="overflow-hidden rounded-3xl bg-white shadow-soft ring-1 ring-ink-100">
              <SmartImage src={assetUrl(a.featured_image)} alt={a.title} kind="news" label={a.category} className="aspect-video w-full" />
              <div className="p-6">
                <div className="flex items-center gap-3 text-xs">
                  <Badge className="capitalize">{a.category}</Badge>
                  <span className="text-ink-500">{formatDate(a.published_at ?? a.created_at)}</span>
                </div>
                <h3 className="mt-3 font-display text-xl font-bold">{a.title}</h3>
                <p className="mt-2 text-sm text-ink-500">{excerpt(a.content, 120)}</p>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

function VisitCta() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  return (
    <section className="section">
      <div className="container-page">
        <div className="relative overflow-hidden rounded-4xl bg-brand-green-dark text-white">
          <div aria-hidden className="absolute -top-20 -right-20 size-80 rounded-full bg-brand-green blur-3xl opacity-50" />
          <div className="relative grid gap-10 p-8 sm:p-12 lg:grid-cols-2 lg:p-16">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/70">Come say hi</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl lg:text-5xl">Your next favorite cup is waiting.</h2>
              <div className="mt-8 space-y-5">
                <p className="flex gap-3"><MapPin className="mt-1 size-5 shrink-0" /> <span className="text-white/85">{formatAddress(contact.address)}</span></p>
                {summarizeHours(hours).map((r) => (
                  <p key={r.days} className="flex gap-3"><Clock className="mt-1 size-5 shrink-0" /><span><strong>{r.days}:</strong> <span className="text-white/85">{r.time}</span></span></p>
                ))}
              </div>
              <div className="mt-10 flex flex-wrap gap-3">
                <a href={mapsDirectionsUrl(contact.map_coordinates)} target="_blank" rel="noopener noreferrer" className={buttonClasses('light', 'lg')}>
                  Get directions <ArrowRight className="size-4" />
                </a>
                <Link to="/contact" className={buttonClasses('outline', 'lg', 'border-white/40 text-white hover:border-white hover:bg-white hover:text-brand-green-dark')}>Contact us</Link>
              </div>
            </div>
            <div className="flex flex-col justify-between gap-8 rounded-3xl bg-brand-black/25 p-8 backdrop-blur">
              <div>
                <h3 className="font-display text-2xl font-bold">Follow the brew</h3>
                <p className="mt-2 text-white/75">New drinks, promos and behind-the-bar moments — follow @arbitercoffee.ph.</p>
              </div>
              <SocialLinks social={contact.social_media} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <>
      <Seo description="Arbiter Coffee Shop — specialty coffee in Bongabong, Oriental Mindoro. Dine in, take out, or get delivery. Open Tuesday to Sunday, 9AM to 9PM." path="/" />
      <Hero />
      <ServiceModes />
      <SignatureMenu />
      <FeaturedBeans />
      <Story />
      <LatestNews />
      <VisitCta />
    </>
  );
}
