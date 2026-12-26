import { SITE, DEFAULT_CONTACT, DEFAULT_HOURS, DAY_ORDER, ensureUrl } from '@/config/brand';
import { useContactInfo, useOperatingHours } from '@/lib/queries';

/**
 * Per-page metadata. React 19 hoists <title>/<meta>/<link> rendered anywhere
 * in the tree into <head>, so no helmet library is needed.
 */
export function Seo({ title, description, path = '' }: { title?: string; description?: string; path?: string }) {
  const fullTitle = title ? `${title} | ${SITE.name}` : `${SITE.name} | Specialty Coffee in Bongabong, Oriental Mindoro`;
  const url = `${SITE.url}${path}`;
  return (
    <>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      <meta property="og:url" content={url} />
      <link rel="canonical" href={url} />
    </>
  );
}

const SCHEMA_DAY: Record<string, string> = {
  monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday', thursday: 'Thursday',
  friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday',
};

/** schema.org CafeOrCoffeeShop structured data for local SEO (Google Maps / rich results). */
export function LocalBusinessJsonLd() {
  const { data: c = DEFAULT_CONTACT } = useContactInfo();
  const { data: h = DEFAULT_HOURS } = useOperatingHours();

  const json = {
    '@context': 'https://schema.org',
    '@type': 'CafeOrCoffeeShop',
    name: SITE.name,
    url: SITE.url,
    image: `${SITE.url}/icons/logo512.png`,
    telephone: c.phone,
    email: c.email,
    servesCuisine: 'Coffee',
    priceRange: '₱₱',
    address: {
      '@type': 'PostalAddress',
      streetAddress: c.address.street,
      addressLocality: c.address.city,
      addressRegion: c.address.province,
      postalCode: c.address.postal_code,
      addressCountry: 'PH',
    },
    geo: { '@type': 'GeoCoordinates', latitude: c.map_coordinates.latitude, longitude: c.map_coordinates.longitude },
    openingHoursSpecification: DAY_ORDER.filter((d) => h[d]?.is_open).map((d) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: SCHEMA_DAY[d],
      opens: h[d].open,
      closes: h[d].close,
    })),
    sameAs: [c.social_media.facebook, c.social_media.instagram, c.social_media.tiktok].map(ensureUrl).filter(Boolean),
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, '\\u003c') }} />;
}
