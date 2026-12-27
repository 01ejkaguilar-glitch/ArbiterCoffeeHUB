import { Link } from 'react-router-dom';
import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { SocialLinks } from '@/components/SocialLinks';
import { useContactInfo, useOperatingHours } from '@/lib/queries';
import { DEFAULT_CONTACT, DEFAULT_HOURS, SITE, formatAddress, mapsDirectionsUrl, toTelHref } from '@/config/brand';
import { summarizeHours } from '@/lib/hours';
import { NAV_LINKS } from './Header';

export function Footer() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();

  return (
    <footer className="relative overflow-hidden bg-brand-black text-white">
      <div aria-hidden className="pointer-events-none absolute -top-40 -right-32 size-[28rem] rounded-full bg-brand-green-dark/30 blur-3xl" />
      <div className="container-page relative grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-12 lg:py-20">
        <div className="lg:col-span-4">
          <Logo variant="white" />
          <p className="mt-5 max-w-sm text-white/80">
            {SITE.tagline} Proudly serving Bongabong, Oriental Mindoro — dine in, take out, or get it delivered.
          </p>
          <SocialLinks social={contact.social_media} className="mt-6" />
        </div>

        <div className="lg:col-span-2">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.18em] text-emerald-400">Explore</h2>
          <ul className="mt-5 space-y-3">
            {NAV_LINKS.slice(1).map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-white/80 transition-colors hover:text-white">{l.label}</Link>
              </li>
            ))}
            <li><Link to="/inquiries" className="text-white/80 transition-colors hover:text-white">Training & Events</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.18em] text-emerald-400">Get in touch</h2>
          <ul className="mt-5 space-y-4 text-white/80">
            <li>
              <a href={mapsDirectionsUrl(contact.map_coordinates)} target="_blank" rel="noopener noreferrer" className="flex gap-3 hover:text-white">
                <MapPin className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden />
                <span>{formatAddress(contact.address)}</span>
              </a>
            </li>
            <li>
              <a href={toTelHref(contact.phone)} className="flex gap-3 hover:text-white">
                <Phone className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden />
                {contact.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${contact.email}`} className="flex gap-3 break-all hover:text-white">
                <Mail className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden />
                {contact.email}
              </a>
            </li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-[0.18em] text-emerald-400">Opening hours</h2>
          <ul className="mt-5 space-y-3">
            {summarizeHours(hours).map((r) => (
              <li key={r.days} className="flex gap-3">
                <Clock className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden />
                <div>
                  <p className="font-medium text-white">{r.days}</p>
                  <p className={r.time === 'Closed' ? 'text-red-300' : 'text-white/80'}>{r.time}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-3 py-6 pb-24 text-sm text-white/75 sm:flex-row lg:pb-6">
          <p>© {new Date().getFullYear()} {SITE.name}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link to="/loyalty-terms" className="transition-colors hover:text-white">Loyalty Terms</Link>
            <Link to="/privacy-policy" className="transition-colors hover:text-white">Privacy Policy</Link>
            <Link to="/terms-of-service" className="transition-colors hover:text-white">Terms of Service</Link>
            <span className="hidden sm:inline" aria-hidden>·</span>
            <span>Made with ☕ in Oriental Mindoro</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
