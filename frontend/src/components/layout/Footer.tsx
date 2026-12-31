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
      <div className="container-page relative grid grid-cols-2 gap-6 py-8 sm:gap-10 sm:py-16 lg:grid-cols-12 lg:py-20">
        <div className="col-span-2 lg:col-span-4">
          <Logo variant="white" />
          <p className="mt-3 max-w-sm text-sm text-white/80 sm:mt-5 sm:text-base">
            {SITE.tagline} Proudly serving Bongabong, Oriental Mindoro — dine in, take out, or get it delivered.
          </p>
          <SocialLinks social={contact.social_media} className="mt-4 sm:mt-6" />
        </div>

        <div className="col-span-1 lg:col-span-2">
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400 sm:text-sm">Explore</h2>
          <ul className="mt-2.5 space-y-1.5 text-sm sm:mt-5 sm:space-y-3 sm:text-base">
            {NAV_LINKS.slice(1).map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-white/80 transition-colors hover:text-white">{l.label}</Link>
              </li>
            ))}
            <li><Link to="/inquiries" className="text-white/80 transition-colors hover:text-white">Training & Events</Link></li>
            <li><Link to="/app" className="text-white/80 transition-colors hover:text-white">Get the App</Link></li>
          </ul>
        </div>

        <div className="col-span-1 lg:col-span-3">
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400 sm:text-sm">Opening hours</h2>
          <ul className="mt-2.5 space-y-2 text-sm sm:mt-5 sm:space-y-3 sm:text-base">
            {summarizeHours(hours).map((r) => (
              <li key={r.days} className="flex gap-2 sm:gap-3">
                <Clock className="mt-0.5 size-4 shrink-0 text-emerald-400 sm:size-5" aria-hidden />
                <div>
                  <p className="font-medium text-white">{r.days}</p>
                  <p className={r.time === 'Closed' ? 'text-red-300' : 'text-white/80'}>{r.time}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="col-span-2 lg:col-span-3">
          <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400 sm:text-sm">Get in touch</h2>
          <ul className="mt-2.5 space-y-2 text-sm text-white/80 sm:mt-5 sm:space-y-4 sm:text-base">
            <li>
              <a href={mapsDirectionsUrl(contact.map_coordinates)} target="_blank" rel="noopener noreferrer" className="flex gap-2.5 hover:text-white sm:gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-emerald-400 sm:size-5" aria-hidden />
                <span>{formatAddress(contact.address)}</span>
              </a>
            </li>
            <li>
              <a href={toTelHref(contact.phone)} className="flex gap-2.5 hover:text-white sm:gap-3">
                <Phone className="mt-0.5 size-4 shrink-0 text-emerald-400 sm:size-5" aria-hidden />
                {contact.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${contact.email}`} className="flex gap-2.5 break-all hover:text-white sm:gap-3">
                <Mail className="mt-0.5 size-4 shrink-0 text-emerald-400 sm:size-5" aria-hidden />
                {contact.email}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col items-center justify-between gap-2 py-4 pb-20 text-xs text-white/75 sm:flex-row sm:gap-3 sm:py-6 sm:text-sm lg:pb-6">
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
