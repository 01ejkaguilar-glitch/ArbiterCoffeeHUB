import type { CoffeeBean } from '@/types/api';

export interface GeoCoord {
  lat: number;
  lng: number;
}

export interface ShopCoords extends GeoCoord {
  label: string;
  sublabel: string;
}

export const ARBITER_SHOP_COORDS: ShopCoords = {
  lat: 12.7436,
  lng: 121.4828,
  label: 'Arbiter Coffee Shop',
  sublabel: 'Bongabong, Oriental Mindoro',
};

export const COFFEE_BELT_LAT = 23.5;

const SUBREGION_COORDS: Array<{ keywords: string[]; label: string; lat: number; lng: number }> = [
  // Ethiopia
  { keywords: ['yirgacheffe', 'yirgachefe'], label: 'Yirgacheffe, Ethiopia', lat: 6.16, lng: 38.2 },
  { keywords: ['sidamo', 'sidama'], label: 'Sidamo, Ethiopia', lat: 6.74, lng: 38.42 },
  { keywords: ['guji'], label: 'Guji, Ethiopia', lat: 5.88, lng: 38.88 },
  { keywords: ['harrar', 'harar'], label: 'Harrar, Ethiopia', lat: 9.31, lng: 42.12 },
  { keywords: ['limu'], label: 'Limu, Ethiopia', lat: 8.15, lng: 36.93 },
  { keywords: ['jimma', 'kaffa', 'kafa'], label: 'Kaffa, Ethiopia', lat: 7.26, lng: 36.24 },
  // Kenya
  { keywords: ['kirinyaga'], label: 'Kirinyaga, Kenya', lat: -0.5, lng: 37.33 },
  { keywords: ['nyeri'], label: 'Nyeri, Kenya', lat: -0.42, lng: 36.95 },
  { keywords: ['muranga', "murang'a"], label: "Murang'a, Kenya", lat: -0.72, lng: 37.15 },
  { keywords: ['kiambu'], label: 'Kiambu, Kenya', lat: -1.17, lng: 36.83 },
  // Tanzania
  { keywords: ['kilimanjaro', 'moshi'], label: 'Kilimanjaro, Tanzania', lat: -3.07, lng: 37.35 },
  { keywords: ['arusha'], label: 'Arusha, Tanzania', lat: -3.39, lng: 36.68 },
  { keywords: ['mbeya'], label: 'Mbeya, Tanzania', lat: -8.9, lng: 33.46 },
  // Colombia
  { keywords: ['huila'], label: 'Huila, Colombia', lat: 2.54, lng: -75.53 },
  { keywords: ['narino', 'nariño'], label: 'Nariño, Colombia', lat: 1.29, lng: -77.36 },
  { keywords: ['cauca'], label: 'Cauca, Colombia', lat: 2.44, lng: -76.61 },
  { keywords: ['tolima'], label: 'Tolima, Colombia', lat: 4.09, lng: -75.15 },
  { keywords: ['antioquia', 'medellin'], label: 'Antioquia, Colombia', lat: 6.25, lng: -75.56 },
  { keywords: ['santander'], label: 'Santander, Colombia', lat: 7.12, lng: -73.12 },
  // Brazil
  { keywords: ['minas gerais', 'sul de minas'], label: 'Sul de Minas, Brazil', lat: -21.55, lng: -45.43 },
  { keywords: ['cerrado'], label: 'Cerrado Mineiro, Brazil', lat: -18.92, lng: -46.99 },
  { keywords: ['mogiana'], label: 'Alta Mogiana, Brazil', lat: -20.54, lng: -47.4 },
  { keywords: ['santos'], label: 'Santos, Brazil', lat: -23.1, lng: -46.6 },
  { keywords: ['espirito santo', 'espírito santo'], label: 'Espírito Santo, Brazil', lat: -20.32, lng: -40.34 },
  // Central America
  { keywords: ['tarrazu', 'tarrazú'], label: 'Tarrazú, Costa Rica', lat: 9.66, lng: -84.03 },
  { keywords: ['antigua'], label: 'Antigua, Guatemala', lat: 14.56, lng: -90.73 },
  { keywords: ['huehuetenango'], label: 'Huehuetenango, Guatemala', lat: 15.32, lng: -91.47 },
  { keywords: ['boquete', 'chiriqui', 'chiriquí'], label: 'Boquete, Panama', lat: 8.78, lng: -82.44 },
  { keywords: ['santa barbara', 'santa bárbara'], label: 'Santa Bárbara, Honduras', lat: 14.92, lng: -88.24 },
  { keywords: ['copan', 'copán'], label: 'Copán, Honduras', lat: 14.84, lng: -89.14 },
  { keywords: ['jinotega'], label: 'Jinotega, Nicaragua', lat: 13.09, lng: -86.0 },
  { keywords: ['matagalpa'], label: 'Matagalpa, Nicaragua', lat: 12.93, lng: -85.92 },
  { keywords: ['chiapas'], label: 'Chiapas, Mexico', lat: 15.47, lng: -92.64 },
  { keywords: ['oaxaca'], label: 'Oaxaca, Mexico', lat: 17.07, lng: -96.73 },
  { keywords: ['veracruz'], label: 'Veracruz, Mexico', lat: 19.54, lng: -96.91 },
  // South America & Caribbean
  { keywords: ['cajamarca'], label: 'Cajamarca, Peru', lat: -7.16, lng: -78.5 },
  { keywords: ['cusco'], label: 'Cusco, Peru', lat: -13.53, lng: -71.97 },
  { keywords: ['blue mountain'], label: 'Blue Mountains, Jamaica', lat: 18.05, lng: -76.58 },
  { keywords: ['kona'], label: 'Kona, Hawaii', lat: 19.64, lng: -155.99 },
  // Indonesia
  { keywords: ['aceh', 'gayo', 'takengon'], label: 'Aceh Gayo, Sumatra', lat: 4.62, lng: 96.84 },
  { keywords: ['sumatra', 'mandheling', 'lintong'], label: 'Sumatra, Indonesia', lat: 2.26, lng: 98.89 },
  { keywords: ['toraja', 'sulawesi'], label: 'Toraja, Sulawesi', lat: -3.0, lng: 119.86 },
  { keywords: ['kintamani', 'bali'], label: 'Kintamani, Bali', lat: -8.24, lng: 115.33 },
  { keywords: ['flores', 'bajawa'], label: 'Flores, Indonesia', lat: -8.78, lng: 120.97 },
  { keywords: ['java', 'ijen'], label: 'East Java, Indonesia', lat: -8.06, lng: 114.24 },
  // Philippines
  { keywords: ['sagada'], label: 'Sagada, Mountain Province', lat: 17.08, lng: 120.9 },
  { keywords: ['atok'], label: 'Atok, Benguet', lat: 16.58, lng: 120.7 },
  { keywords: ['benguet', 'baguio'], label: 'Benguet, Philippines', lat: 16.56, lng: 120.69 },
  { keywords: ['kalinga'], label: 'Kalinga, Philippines', lat: 17.45, lng: 121.2 },
  { keywords: ['cordillera', 'ifugao', 'mountain province'], label: 'Cordillera, Philippines', lat: 17.1, lng: 121.0 },
  { keywords: ['mt. apo', 'mount apo', 'mt apo'], label: 'Mt. Apo, Davao', lat: 6.99, lng: 125.27 },
  { keywords: ['bukidnon', 'kitanglad'], label: 'Bukidnon, Philippines', lat: 8.15, lng: 125.13 },
  { keywords: ['davao'], label: 'Davao, Philippines', lat: 7.07, lng: 125.61 },
  { keywords: ['cavite', 'amadeo', 'tagaytay'], label: 'Amadeo, Cavite', lat: 14.17, lng: 120.92 },
  { keywords: ['mindoro', 'bongabong'], label: 'Oriental Mindoro, Philippines', lat: 12.74, lng: 121.48 },
  // Rest of Asia & Oceania
  { keywords: ['dalat', 'da lat', 'đà lạt', 'lam dong'], label: 'Da Lat, Vietnam', lat: 11.94, lng: 108.45 },
  { keywords: ['buon ma thuot', 'dak lak'], label: 'Dak Lak, Vietnam', lat: 12.67, lng: 108.04 },
  { keywords: ['chiang mai', 'doi chang'], label: 'Chiang Mai, Thailand', lat: 18.79, lng: 98.98 },
  { keywords: ['yunnan', 'pu-erh', "pu'er"], label: 'Yunnan, China', lat: 22.8, lng: 100.97 },
  { keywords: ['coorg', 'kodagu', 'chikmagalur', 'bababudangiri'], label: 'Chikmagalur, India', lat: 13.32, lng: 75.77 },
  { keywords: ['western highlands', 'eastern highlands', 'goroka', 'mount hagen', 'waghi'], label: 'Highlands, Papua New Guinea', lat: -6.08, lng: 145.39 },
];

const COUNTRY_COORDS: Array<{ keywords: string[]; label: string; lat: number; lng: number }> = [
  { keywords: ['papua new guinea', 'png'], label: 'Papua New Guinea', lat: -6.08, lng: 145.39 },
  { keywords: ['costa rica', 'costa rican'], label: 'Costa Rica', lat: 9.75, lng: -83.75 },
  { keywords: ['el salvador', 'salvadoran'], label: 'El Salvador', lat: 13.79, lng: -88.9 },
  { keywords: ['dominican republic', 'dominican'], label: 'Dominican Republic', lat: 18.74, lng: -70.16 },
  { keywords: ['timor-leste', 'timor leste', 'east timor'], label: 'Timor-Leste', lat: -8.87, lng: 125.73 },
  { keywords: ['ethiopia', 'ethiopian'], label: 'Ethiopia', lat: 7.5, lng: 39.0 },
  { keywords: ['colombia', 'colombian'], label: 'Colombia', lat: 4.57, lng: -74.3 },
  { keywords: ['brazil', 'brazilian', 'brasil'], label: 'Brazil', lat: -19.0, lng: -46.5 },
  { keywords: ['kenya', 'kenyan'], label: 'Kenya', lat: -0.45, lng: 37.0 },
  { keywords: ['tanzania', 'tanzanian'], label: 'Tanzania', lat: -3.4, lng: 36.7 },
  { keywords: ['guatemala', 'guatemalan'], label: 'Guatemala', lat: 14.8, lng: -90.5 },
  { keywords: ['honduras', 'honduran'], label: 'Honduras', lat: 14.6, lng: -87.2 },
  { keywords: ['nicaragua', 'nicaraguan'], label: 'Nicaragua', lat: 12.95, lng: -85.8 },
  { keywords: ['panama', 'panamanian'], label: 'Panama', lat: 8.75, lng: -82.4 },
  { keywords: ['mexico', 'mexican'], label: 'Mexico', lat: 17.0, lng: -95.0 },
  { keywords: ['peru', 'peruvian'], label: 'Peru', lat: -9.19, lng: -75.01 },
  { keywords: ['ecuador', 'ecuadorian'], label: 'Ecuador', lat: -1.83, lng: -78.18 },
  { keywords: ['bolivia', 'bolivian'], label: 'Bolivia', lat: -16.29, lng: -67.53 },
  { keywords: ['venezuela', 'venezuelan'], label: 'Venezuela', lat: 8.59, lng: -71.14 },
  { keywords: ['jamaica', 'jamaican'], label: 'Jamaica', lat: 18.11, lng: -77.3 },
  { keywords: ['haiti', 'haitian'], label: 'Haiti', lat: 18.97, lng: -72.29 },
  { keywords: ['cuba', 'cuban'], label: 'Cuba', lat: 21.52, lng: -77.78 },
  { keywords: ['hawaii', 'hawaiian'], label: 'Hawaii', lat: 19.64, lng: -155.99 },
  { keywords: ['philippines', 'philippine', 'filipino'], label: 'Philippines', lat: 14.6, lng: 121.0 },
  { keywords: ['indonesia', 'indonesian'], label: 'Indonesia', lat: -2.5, lng: 115.0 },
  { keywords: ['vietnam', 'vietnamese'], label: 'Vietnam', lat: 12.2, lng: 108.3 },
  { keywords: ['thailand', 'thai'], label: 'Thailand', lat: 18.8, lng: 99.0 },
  { keywords: ['laos', 'laotian', 'lao'], label: 'Laos', lat: 15.12, lng: 106.2 },
  { keywords: ['myanmar', 'burma', 'burmese'], label: 'Myanmar', lat: 20.8, lng: 96.9 },
  { keywords: ['india', 'indian'], label: 'India', lat: 12.9, lng: 76.2 },
  { keywords: ['china', 'chinese'], label: 'China', lat: 23.0, lng: 101.0 },
  { keywords: ['yemen', 'yemeni'], label: 'Yemen', lat: 15.35, lng: 44.2 },
  { keywords: ['rwanda', 'rwandan'], label: 'Rwanda', lat: -1.94, lng: 29.87 },
  { keywords: ['burundi', 'burundian'], label: 'Burundi', lat: -3.37, lng: 29.92 },
  { keywords: ['uganda', 'ugandan'], label: 'Uganda', lat: 1.0, lng: 33.8 },
  { keywords: ['malawi'], label: 'Malawi', lat: -11.4, lng: 33.9 },
  { keywords: ['zambia'], label: 'Zambia', lat: -12.5, lng: 31.1 },
  { keywords: ['congo', 'drc'], label: 'DR Congo', lat: -1.8, lng: 29.0 },
  { keywords: ['cameroon'], label: 'Cameroon', lat: 5.5, lng: 10.5 },
  { keywords: ['madagascar'], label: 'Madagascar', lat: -19.0, lng: 46.8 },
  { keywords: ['nepal', 'nepali'], label: 'Nepal', lat: 27.9, lng: 84.4 },
  { keywords: ['taiwan', 'taiwanese'], label: 'Taiwan', lat: 23.5, lng: 120.7 },
  { keywords: ['sri lanka'], label: 'Sri Lanka', lat: 7.29, lng: 80.63 },
];

export const REGION_GROUP_COORDS: Record<string, GeoCoord> = {
  asia: { lat: 14.0, lng: 112.0 },
  'southeast asia': { lat: 12.0, lng: 114.0 },
  'east africa': { lat: 1.5, lng: 37.5 },
  africa: { lat: 2.0, lng: 32.0 },
  'central america': { lat: 13.0, lng: -87.0 },
  'south america': { lat: -10.0, lng: -64.0 },
  'latin america': { lat: 2.0, lng: -74.0 },
  oceania: { lat: -6.0, lng: 145.0 },
  pacific: { lat: -6.0, lng: 147.0 },
  caribbean: { lat: 18.5, lng: -74.0 },
  'middle east': { lat: 15.5, lng: 44.5 },
};

export interface MappedBeanOrigin {
  bean: CoffeeBean;
  lat: number;
  lng: number;
  matchedLocation: string;
  elevationMeters: number | null;
  pinHeight: number;
  distanceToShopKm: number;
  isServingToday: boolean;
  isVisible: boolean;
}

/** Word-boundary match to prevent short aliases (e.g. "lao", "png", "drc") matching unrelated substrings. */
function matchesKeyword(haystack: string, keyword: string): boolean {
  if (!haystack || !keyword) return false;
  if (keyword.length <= 4 && !keyword.includes(' ')) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(haystack);
  }
  return haystack.includes(keyword);
}

/** Parses elevations like "1525 M", "1600 - 1800 M", "1,200–1,500 masl" into midpoint meters. */
export function parseElevationMeters(elevation?: string | null): number | null {
  if (!elevation) return null;
  const cleaned = elevation.replace(/,/g, '');
  const matches = cleaned.match(/\d{3,4}(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return null;

  const values = matches
    .map((m) => Number.parseFloat(m))
    .filter((v) => Number.isFinite(v) && v >= 100 && v <= 4000);

  if (values.length === 0) return null;
  if (values.length === 1) return Math.round(values[0]);
  return Math.round((values[0] + values[1]) / 2);
}

/** Maps elevation in meters (500–2400m) linearly to a 3D pin stem height (0.05–0.15 globe radii). */
export function elevationToPinHeight(meters: number | null): number {
  if (meters === null) return 0.075;
  const clamped = Math.max(500, Math.min(2400, meters));
  const t = (clamped - 500) / (2400 - 500);
  return 0.05 + t * 0.1;
}

/** Great-circle distance in kilometers using the Haversine formula. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Resolves `(lat, lng)` aligned with Three.js SphereGeometry default UV mapping:
 * `u = (lng + 180) / 360`, `v = (lat + 90) / 180`.
 */
export function latLngToVector3(lat: number, lng: number, radius = 1): [number, number, number] {
  const latRad = (lat * Math.PI) / 180;
  const lngRad = (lng * Math.PI) / 180;
  const cosLat = Math.cos(latRad);
  return [
    radius * cosLat * Math.cos(lngRad),
    radius * Math.sin(latRad),
    -radius * cosLat * Math.sin(lngRad),
  ];
}

export function resolveBeanCoordinates(
  bean: Pick<CoffeeBean, 'name' | 'origin_country' | 'region'>,
): { lat: number; lng: number; matchedLocation: string } {
  const fields = [bean.region ?? '', bean.name ?? '', bean.origin_country ?? '']
    .map((v) => v.toLowerCase().trim())
    .filter(Boolean);

  // 1. Sub-region match across region -> name -> origin_country
  for (const text of fields) {
    for (const entry of SUBREGION_COORDS) {
      if (entry.keywords.some((kw) => matchesKeyword(text, kw))) {
        return { lat: entry.lat, lng: entry.lng, matchedLocation: entry.label };
      }
    }
  }

  // 2. Country / demonym match across name -> region -> origin_country
  const countryFields = [bean.name ?? '', bean.region ?? '', bean.origin_country ?? '']
    .map((v) => v.toLowerCase().trim())
    .filter(Boolean);
  for (const text of countryFields) {
    for (const entry of COUNTRY_COORDS) {
      if (entry.keywords.some((kw) => matchesKeyword(text, kw))) {
        return { lat: entry.lat, lng: entry.lng, matchedLocation: entry.label };
      }
    }
  }

  // 3. Broad region group match (e.g. origin_country = "East Africa" or "Central America")
  for (const text of fields) {
    for (const [key, coord] of Object.entries(REGION_GROUP_COORDS)) {
      if (text.includes(key)) {
        return {
          lat: coord.lat,
          lng: coord.lng,
          matchedLocation: bean.origin_country || bean.name,
        };
      }
    }
  }

  return {
    lat: ARBITER_SHOP_COORDS.lat,
    lng: ARBITER_SHOP_COORDS.lng,
    matchedLocation: bean.origin_country || ARBITER_SHOP_COORDS.sublabel,
  };
}

/**
 * Maps beans onto the globe with deterministic tiny circular offsets whenever
 * multiple beans share the same coordinate so every pin remains individually clickable.
 */
export function mapBeansToGlobe(
  beans: CoffeeBean[],
  options?: { visibleIds?: Set<number>; todayIds?: Set<number> },
): MappedBeanOrigin[] {
  const buckets = new Map<string, number[]>();
  const resolved = beans.map((bean, index) => {
    const coord = resolveBeanCoordinates(bean);
    const key = `${coord.lat.toFixed(2)},${coord.lng.toFixed(2)}`;
    const list = buckets.get(key) ?? [];
    list.push(index);
    buckets.set(key, list);
    return { bean, coord, key };
  });

  return resolved.map(({ bean, coord, key }, index) => {
    const siblings = buckets.get(key) ?? [index];
    let lat = coord.lat;
    let lng = coord.lng;

    if (siblings.length > 1) {
      const slot = siblings.indexOf(index);
      const angle = (slot / siblings.length) * Math.PI * 2;
      const spread = 1.8 + Math.min(siblings.length, 6) * 0.25;
      lat = coord.lat + Math.sin(angle) * spread * 0.72;
      lng = coord.lng + Math.cos(angle) * spread;
    }

    const elevationMeters = parseElevationMeters(bean.elevation);
    return {
      bean,
      lat,
      lng,
      matchedLocation: coord.matchedLocation,
      elevationMeters,
      pinHeight: elevationToPinHeight(elevationMeters),
      distanceToShopKm: distanceKm(coord.lat, coord.lng, ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng),
      isServingToday: options?.todayIds ? options.todayIds.has(bean.id) : false,
      isVisible: options?.visibleIds ? options.visibleIds.has(bean.id) : true,
    };
  });
}

/** Picks a smooth camera target for a region tab ('all' returns Arbiter Mindoro + Asia view). */
export function resolveRegionFocus(regionKey: string, mapped: MappedBeanOrigin[]): GeoCoord {
  const normalized = regionKey.trim().toLowerCase();
  if (!normalized || normalized === 'all') {
    return { lat: 10.5, lng: 106.0 };
  }

  const matching = mapped.filter(
    (m) =>
      m.isVisible ||
      m.bean.origin_country?.toLowerCase() === normalized ||
      m.matchedLocation.toLowerCase().includes(normalized),
  );

  if (matching.length > 0) {
    // Circular mean for longitude so Pacific/Asia origins don't average across 0°
    let x = 0;
    let y = 0;
    let latSum = 0;
    for (const m of matching) {
      const lngRad = (m.lng * Math.PI) / 180;
      x += Math.cos(lngRad);
      y += Math.sin(lngRad);
      latSum += m.lat;
    }
    return {
      lat: Math.max(-25, Math.min(25, latSum / matching.length)),
      lng: (Math.atan2(y, x) * 180) / Math.PI,
    };
  }

  return REGION_GROUP_COORDS[normalized] ?? { lat: ARBITER_SHOP_COORDS.lat, lng: ARBITER_SHOP_COORDS.lng };
}
