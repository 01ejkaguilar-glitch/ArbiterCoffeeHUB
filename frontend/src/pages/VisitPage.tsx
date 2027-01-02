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
import { DAY_LABEL, formatDateRangeLabel, formatTime, getUpcomingOverrides } from '@/lib/hours';
import { cn } from '@/lib/utils';

export default function VisitPage() {
  const { data: contact = DEFAULT_CONTACT } = useContactInfo();
  const { data: hours = DEFAULT_HOURS } = useOperatingHours();
  const status = useOpenStatus();
  const [copied, setCopied] = useState(false);

  const fullAddress = formatAddress(contact.address);
  const upcomingOverrides = getUpcomingOverrides(hours, new Date(), 14);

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
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <OpenStatusBadge variant="glass" />
        </div>
        <div className="mt-3.5 grid grid-cols-3 gap-1.5 sm:mt-5 sm:flex sm:flex-wrap sm:gap-2">
          <a
            href={mapsDirectionsUrl(contact.map_coordinates)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-semibold text-brand-green-dark shadow-soft transition-colors hover:bg-leaf-50 sm:min-h-11 sm:gap-1.5 sm:px-4 sm:text-sm"
          >
            <Navigation className="size-3.5 sm:size-4" aria-hidden /> Directions
          </a>
          <a
            href={toTelHref(contact.phone)}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/20 sm:min-h-11 sm:gap-1.5 sm:px-4 sm:text-sm"
          >
            <Phone className="size-3.5 sm:size-4" aria-hidden /> Call Us
          </a>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 text-[11px] font-semibold text-white backdrop-blur transition-colors hover:bg-white/20 sm:min-h-11 sm:gap-1.5 sm:px-4 sm:text-sm"
          >
            {copied ? <Check className="size-3.5 sm:size-4" aria-hidden /> : <Copy className="size-3.5 sm:size-4" aria-hidden />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </PageHero>

      <section className="section pt-5 sm:pt-12">
        <div className="container-page grid gap-4 sm:gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="space-y-3 lg:col-span-7 lg:space-y-4">
            <div className="overflow-hidden rounded-2xl border border-ink-100 bg-ink-50 shadow-soft sm:rounded-3xl">
              <iframe
                title="Arbiter Coffee Shop location on Google Maps"
                src={mapsEmbedUrl(contact.map_coordinates)}
                className="aspect-[16/10] w-full border-0 sm:aspect-[16/11]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:flex-row sm:items-center sm:gap-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
                  <MapPin className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-brand-black">{fullAddress}</p>
                  <p className="mt-0.5 font-mono text-xs text-ink-500">
                    {contact.map_coordinates.latitude.toFixed(6)}, {contact.map_coordinates.longitude.toFixed(6)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
                <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
                  {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
                <a
                  href={mapsDirectionsUrl(contact.map_coordinates)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses('primary', 'sm')}
                >
                  <Navigation className="size-4" aria-hidden /> Directions
                </a>
              </div>
            </div>
          </div>

          <div className="space-y-3.5 lg:col-span-5 lg:space-y-6">
            <div className="rounded-2xl border border-ink-100 bg-white p-3.5 shadow-soft sm:rounded-3xl sm:p-8">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark sm:size-9">
                    <Clock className="size-4" aria-hidden />
                  </span>
                  <h2 className="font-display text-lg font-bold sm:text-2xl">Operating Hours</h2>
                </div>
                <OpenStatusBadge showDetail={false} />
              </div>

              {upcomingOverrides.length > 0 && (
                <div className="mt-3 space-y-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 sm:mt-4 sm:p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    Special &amp; Upcoming Hours
                  </p>
                  <ul className="space-y-1.5">
                    {upcomingOverrides.map(({ override, isActiveToday }) => (
                      <li key={override.id} className="text-xs text-amber-950">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold">
                            {override.label}{' '}
                            <span className="font-normal text-amber-800">
                              ({formatDateRangeLabel(override.start_date, override.end_date)})
                            </span>
                          </span>
                          <span className={cn('font-semibold tabular-nums', !override.is_open && 'text-red-700')}>
                            {override.is_open
                              ? `${formatTime(override.open)} – ${formatTime(override.close)}`
                              : 'Closed All Day'}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-amber-800">
                          {isActiveToday && (
                            <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                              Active Today
                            </span>
                          )}
                          {override.note && <span>{override.note}</span>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <dl className="mt-3 divide-y divide-ink-100 sm:mt-5">
                {DAY_ORDER.map((day) => {
                  const slot = hours[day];
                  const isToday = status.today === day;
                  const todayOverride = isToday ? status.activeOverride : null;
                  const effOpen = todayOverride ? todayOverride.is_open : Boolean(slot?.is_open);
                  const effOpenTime = todayOverride ? todayOverride.open : slot?.open;
                  const effCloseTime = todayOverride ? todayOverride.close : slot?.close;
                  return (
                    <div
                      key={day}
                      className={cn(
                        'flex items-center justify-between py-2 text-xs sm:py-3 sm:text-sm',
                        isToday && 'my-1 rounded-xl bg-leaf-50 px-2.5 font-semibold text-brand-green-dark ring-1 ring-brand-green/20 sm:px-3',
                      )}
                    >
                      <dt className="flex flex-wrap items-center gap-2">
                        {DAY_LABEL[day]}
                        {isToday && <Badge tone="green" className="px-2 py-0.5 text-[10px]">Today</Badge>}
                        {todayOverride && (
                          <Badge tone="muted" className="bg-amber-100 px-2 py-0.5 text-[10px] text-amber-900 ring-amber-200">
                            Special
                          </Badge>
                        )}
                      </dt>
                      <dd className={cn('tabular-nums', effOpen ? '' : 'font-medium text-red-600')}>
                        {effOpen ? `${formatTime(effOpenTime)} – ${formatTime(effCloseTime)}` : 'Closed'}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>

            <div className="rounded-2xl bg-linear-to-br from-brand-black to-[#0d2417] p-3.5 text-white shadow-soft sm:rounded-3xl sm:p-8">
              <h2 className="font-display text-lg font-bold sm:text-2xl">Contact & Services</h2>
              <div className="mt-3 flex flex-wrap gap-1.5 sm:mt-4 sm:gap-2">
                <Badge tone="light">Dine-in</Badge>
                <Badge tone="light">Take-out</Badge>
                <Badge tone="light">Delivery</Badge>
              </div>

              <ul className="mt-4 space-y-2 text-xs text-white/85 sm:mt-6 sm:space-y-3 sm:text-sm">
                <li>
                  <a
                    href={toTelHref(contact.phone)}
                    className="flex items-center gap-3 rounded-xl bg-white/6 p-3 transition-colors hover:bg-white/12"
                  >
                    <Phone className="size-4 shrink-0 text-emerald-300" aria-hidden />
                    {contact.phone}
                  </a>
                </li>
                <li>
                  <a
                    href={`mailto:${contact.email}`}
                    className="flex items-center gap-3 rounded-xl bg-white/6 p-3 break-all transition-colors hover:bg-white/12"
                  >
                    <Mail className="size-4 shrink-0 text-emerald-300" aria-hidden />
                    {contact.email}
                  </a>
                </li>
              </ul>

              <div className="mt-6 border-t border-white/10 pt-5">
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
