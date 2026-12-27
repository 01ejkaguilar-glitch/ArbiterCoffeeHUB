import { useState } from 'react';
import { Check, Clock, Copy, Mail, MapPin, Navigation, Phone } from 'lucide-react';
import { Seo } from '@/components/Seo';
import { PageHero } from '@/components/PageHero';
import { OpenStatusBadge, useOpenStatus } from '@/components/OpenStatus';
import { SocialLinks } from '@/components/SocialLinks';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Badge } from '@/components/ui/primitives';
import { useContactInfo, useOperatingHours } from '@/lib/queries';
import {
  DAY_ORDER,
  DEFAULT_CONTACT,
  DEFAULT_HOURS,
  formatAddress,
  mapsDirectionsUrl,
  mapsEmbedUrl,
  toTelHref,
} from '@/config/brand';
import { DAY_LABEL, formatTime } from '@/lib/hours';
import { cn } from '@/lib/utils';

export default function VisitPage() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  const status = useOpenStatus();
  const [copied, setCopied] = useState(false);

  const fullAddress = formatAddress(contact.address);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  return (
    <>
      <Seo
        title="Visit Us"
        description={`Visit Arbiter Coffee Shop at ${fullAddress}. Open Tuesday to Sunday, 9:00 AM – 9:00 PM (Closed Mondays).`}
        path="/visit"
      />

      <PageHero
        eyebrow="Bongabong, Oriental Mindoro"
        title="Visit the café"
        description="Drop by for a quiet morning pour-over, afternoon catch-ups, or pick up your pre-ordered favorites."
      >
        <div className="mt-6">
          <OpenStatusBadge variant="glass" />
        </div>
      </PageHero>

      <section className="section">
        <div className="container-page grid gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-4 lg:col-span-7">
            <div className="overflow-hidden rounded-3xl border border-ink-100 bg-ink-50 shadow-soft">
              <iframe
                title="Arbiter Coffee Shop location on Google Maps"
                src={mapsEmbedUrl(contact.map_coordinates)}
                className="aspect-[4/3] w-full border-0 sm:aspect-[16/11]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-4 shadow-soft">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-5 shrink-0 text-brand-green-dark" aria-hidden />
                <div>
                  <p className="font-semibold text-brand-black">{fullAddress}</p>
                  <p className="text-xs text-ink-500">
                    {contact.map_coordinates.latitude.toFixed(6)}, {contact.map_coordinates.longitude.toFixed(6)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={handleCopy}>
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? 'Copied' : 'Copy Address'}
                </Button>
                <a
                  href={mapsDirectionsUrl(contact.map_coordinates)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses('primary', 'sm')}
                >
                  <Navigation className="size-4" aria-hidden /> Get Directions
                </a>
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-soft sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Clock className="size-5 text-brand-green-dark" aria-hidden />
                  <h2 className="font-display text-2xl font-bold">Operating Hours</h2>
                </div>
                <OpenStatusBadge showDetail={false} />
              </div>

              <dl className="mt-6 divide-y divide-ink-100">
                {DAY_ORDER.map((day) => {
                  const slot = hours[day];
                  const isToday = status.today === day;
                  return (
                    <div
                      key={day}
                      className={cn(
                        'flex items-center justify-between py-3 text-sm',
                        isToday && 'rounded-xl bg-leaf-50 px-3 font-semibold text-brand-green-dark',
                      )}
                    >
                      <dt className="flex items-center gap-2">
                        {DAY_LABEL[day]}
                        {isToday && <Badge tone="green" className="px-2 py-0.5 text-[10px]">Today</Badge>}
                      </dt>
                      <dd className={slot?.is_open ? '' : 'font-medium text-red-600'}>
                        {slot?.is_open ? `${formatTime(slot.open)} – ${formatTime(slot.close)}` : 'Closed'}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div className="rounded-3xl bg-brand-black p-6 text-white shadow-soft sm:p-8">
              <h2 className="font-display text-2xl font-bold">Contact & Services</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge tone="light">Dine-in</Badge>
                <Badge tone="light">Take-out</Badge>
                <Badge tone="light">Delivery</Badge>
              </div>

              <ul className="mt-6 space-y-4 text-sm text-white/80">
                <li>
                  <a href={toTelHref(contact.phone)} className="flex items-center gap-3 hover:text-white">
                    <Phone className="size-4 shrink-0 text-brand-green" aria-hidden />
                    {contact.phone}
                  </a>
                </li>
                <li>
                  <a href={`mailto:${contact.email}`} className="flex items-center gap-3 break-all hover:text-white">
                    <Mail className="size-4 shrink-0 text-brand-green" aria-hidden />
                    {contact.email}
                  </a>
                </li>
              </ul>

              <div className="mt-6 border-t border-white/10 pt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Follow us</p>
                <SocialLinks social={contact.social_media} />
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
