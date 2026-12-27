import { Link } from 'react-router-dom';
import { ArrowLeft, Coffee, Gift, MapPin, UtensilsCrossed } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { ButtonLink } from '@/components/ui/Button';

const QUICK_LINKS = [
  { to: '/menu', label: 'Browse Menu', sub: 'Espresso, cold brew & bites', Icon: UtensilsCrossed },
  { to: '/account/rewards', label: 'Loyalty Card', sub: 'Collect 10 stamps', Icon: Gift },
  { to: '/visit', label: 'Visit Us', sub: 'Bongabong café hours', Icon: MapPin },
];

export default function NotFoundPage() {
  return (
    <section className="relative flex min-h-[82dvh] items-center justify-center overflow-hidden bg-linear-to-b from-leaf-50/70 via-white to-ink-50/60 px-4 pt-24 pb-16">
      <Seo title="Page Not Found" path="/404" />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,146,69,0.12),transparent_60%)]"
      />

      <div className="container-page relative max-w-xl text-center">
        <div className="relative mx-auto flex size-20 items-center justify-center rounded-3xl bg-brand-green-dark text-white shadow-lift">
          <Coffee className="size-10" aria-hidden />
          <span className="absolute -top-2 -right-3 rounded-full border-2 border-white bg-brand-black px-2.5 py-0.5 font-mono text-xs font-bold text-white shadow-xs">
            404
          </span>
        </div>

        <p className="eyebrow mt-6">Page Not Found</p>
        <h1 className="mt-2 font-display text-4xl font-bold text-brand-black sm:text-5xl">
          Looks like this cup is empty.
        </h1>
        <p className="mx-auto mt-4 max-w-md text-sm text-ink-500 sm:text-base">
          The page you're looking for may have moved or doesn't exist. Let's get you back to fresh coffee.
        </p>

        <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
          <ButtonLink to="/" size="lg">
            <ArrowLeft className="size-4" aria-hidden /> Back Home
          </ButtonLink>
          <ButtonLink to="/menu" variant="outline" size="lg">
            Explore Menu
          </ButtonLink>
        </div>

        <div className="mt-10 grid gap-2.5 text-left sm:grid-cols-3">
          {QUICK_LINKS.map(({ to, label, sub, Icon }) => (
            <Link
              key={to}
              to={to}
              className="group rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-green/35 hover:shadow-lift"
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark transition-colors group-hover:bg-brand-green-dark group-hover:text-white">
                <Icon className="size-4" aria-hidden />
              </span>
              <p className="mt-2.5 text-sm font-bold text-brand-black">{label}</p>
              <p className="text-xs text-ink-500">{sub}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
