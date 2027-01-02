import type { MilestoneCategory, TimelineEntry } from '@/types/api';

export const MILESTONE_CATEGORY_META: Record<
  MilestoneCategory,
  { label: string; badgeClass: string }
> = {
  origin: {
    label: 'Origin',
    badgeClass: 'bg-leaf-50 text-brand-green-dark ring-brand-green/20',
  },
  opening: {
    label: 'Opening',
    badgeClass: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
  award: {
    label: 'Award',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  menu: {
    label: 'Menu & Craft',
    badgeClass: 'bg-orange-50 text-orange-800 ring-orange-200',
  },
  community: {
    label: 'Community',
    badgeClass: 'bg-sky-50 text-sky-800 ring-sky-200',
  },
  expansion: {
    label: 'Expansion',
    badgeClass: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
  },
  digital: {
    label: 'Digital',
    badgeClass: 'bg-ink-100 text-ink-700 ring-ink-200',
  },
};

export const ORIGIN_STORY_PARAGRAPHS: string[] = [
  'The journey began in July 2022 as Café Molecules, following the pandemic, as the founders set out to introduce a third-wave specialty coffee concept to Oriental Mindoro. Seeing a local market dominated by commercial coffee, they envisioned a space dedicated to nuanced natural flavors and brewing artistry.',
  'In August 2022, while returning to Dubai, the hexagon became the symbol of their vision — representing the intricate molecular complexity of coffee beans. By September 2022, the business plan was finalized, and the owner made the bold decision to leave his Dubai-based career after five years to build the dream at home.',
  'October 2022 launched home-based Flask Drip Coffee bottles brewed for at least seven hours in a Japanese Cold Drip tower using single-origin beans from around the world. Growing curiosity sparked Barista Workshops and Seminars for enthusiasts and local business owners.',
  'After a December 2022 trademark hurdle retired the name “Café Molecules,” the shop opened a trial run in January 2023 as Arbiter Coffee Shop — officially opening its doors in April 2023 at Bagong Bayan 2, Bongabong, Oriental Mindoro.',
  'Today, Arbiter proudly serves single-origin espresso, pour-over, and infused beverages with no artificial flavorings or syrups, paired with homemade pastries, Japanese Snacks (Starters), and Japanese-inspired rice bowls and noodles.',
];

export interface OfficialTimelineItem extends TimelineEntry {
  dateLabel: string;
  date_label: string;
  category: MilestoneCategory;
  highlight: string;
  order: number;
}

export const OFFICIAL_TIMELINE: OfficialTimelineItem[] = [
  {
    id: 1,
    year: 2022,
    dateLabel: 'July 2022',
    date_label: 'July 2022',
    category: 'origin',
    highlight: 'Third-Wave Vision',
    order: 1,
    title: 'The Spark — Café Molecules',
    description:
      'Born after the pandemic with a mission to bring third-wave specialty coffee to Bongabong, Oriental Mindoro — moving beyond commercial coffee to showcase natural origin flavors.',
  },
  {
    id: 2,
    year: 2022,
    dateLabel: 'August 2022',
    date_label: 'August 2022',
    category: 'origin',
    highlight: 'Hexagon Emblem',
    order: 2,
    title: 'The Hexagon Concept',
    description:
      'Taking shape during a return to Dubai, the hexagon was chosen to symbolize the intricate complexity of specialty coffee beans under the original “Molecules” concept.',
  },
  {
    id: 3,
    year: 2022,
    dateLabel: 'September 2022',
    date_label: 'September 2022',
    category: 'origin',
    highlight: 'Dubai to Mindoro',
    order: 3,
    title: 'All In on the Dream',
    description:
      'The business plan was finalized and the founder made the leap to leave a five-year career in Dubai to pursue specialty coffee full-time in Mindoro.',
  },
  {
    id: 4,
    year: 2022,
    dateLabel: 'October 2022',
    date_label: 'October 2022',
    category: 'menu',
    highlight: '7-Hr Cold Drip',
    order: 4,
    title: '7-Hour Flask Drip Launch & Workshops',
    description:
      'Launched home-based Japanese Cold Drip Flask bottles brewed 7+ hours with single-origin beans, alongside Barista Workshops and Seminars to introduce specialty coffee locally.',
  },
  {
    id: 5,
    year: 2022,
    dateLabel: 'December 2022',
    date_label: 'December 2022',
    category: 'community',
    highlight: 'Brand Evolution',
    order: 5,
    title: 'The Pivot Beyond “Café Molecules”',
    description:
      'A trademark registration issue forced retiring the name “Café Molecules.” Rather than slowing down, rising demand pushed the family to build a physical coffee shop.',
  },
  {
    id: 6,
    year: 2023,
    dateLabel: 'January 2023',
    date_label: 'January 2023',
    category: 'opening',
    highlight: 'Soft Trial Run',
    order: 6,
    title: 'Trial Run & Becoming “Arbiter”',
    description:
      'Opened for a soft trial run with expanded drinks and seating. Adopted the name “Arbiter” to embody mediating and delivering exceptional coffee experiences.',
  },
  {
    id: 7,
    year: 2023,
    dateLabel: 'April 2023',
    date_label: 'April 2023',
    category: 'opening',
    highlight: 'BB2 Grand Opening',
    order: 7,
    title: 'Official Grand Opening in BB2, Bongabong',
    description:
      'Officially opened in Bagong Bayan 2, Bongabong, Oriental Mindoro — championing single-origin brews without artificial syrups, homemade pastries, and Japanese-inspired fare.',
  },
];

export const BRAND_PILLARS = [
  {
    key: 'objectives',
    title: 'Objectives',
    text: 'Introduce the artisan craft of extracting distinct natural tastes from international and local single-origin beans without artificial flavors, shaping coffee culture in our community.',
  },
  {
    key: 'mission',
    title: 'Mission',
    text: 'Uplift the standards of customer service in the third-wave coffee concept across the community.',
  },
  {
    key: 'vision',
    title: 'Vision',
    text: 'Become a destination where beginners and coffee enthusiasts gather to appreciate and share the same passion of the Arbiters for coffee.',
  },
  {
    key: 'goal',
    title: 'Goal',
    text: 'Expand the brand and be recognized for its passion for specialty coffee, reaching more communities to bring third-wave coffee experiences as Arbiter.',
  },
] as const;

export const WHY_ARBITER = {
  title: 'Why Arbiter Coffee?',
  definition:
    'An Arbiter — defined as a mediator or judge (Merriam-Webster) and a person with strong influence on trends (Oxford Languages) — mediates quality coffee from lower to higher grade.',
  detail:
    'Synonymous with a coffee connoisseur or sommelier, every guest becomes an “Arbiter of Coffee” by exploring, comparing, and appreciating distinct natural tasting notes.',
} as const;

export const WHAT_IS_SPECIALTY_COFFEE = {
  title: 'What is Specialty Coffee?',
  scale: '80 – 100 SCA Points',
  detail:
    'Specialty (Third-Wave) coffee refers to Arabica beans scored 80 points or higher on the 100-point scale by the Specialty Coffee Association (SCA) — brewed to honor origin, elevation, and natural flavor without artificial syrups.',
} as const;

export const OFFICIAL_AWARDS = [
  {
    id: 'world-class-2023',
    title: 'World Class Philippines',
    year: '2023',
    subtitle: 'Recognized for Specialty Coffee Excellence',
  },
  {
    id: 'q-asia-2023-2024',
    title: "Q Asia's Seal of Quality Excellence",
    year: '2023–2024',
    subtitle: 'Quality Excellence Awardee',
  },
] as const;

export const QUICK_SHIFT_REMINDERS = [
  { label: 'Pre-Shift Check', text: 'Confirm unavailable items for the day & new quarterly offerings before assisting guests.' },
  { label: 'Water Refill', text: 'Available before 4:00 PM — call for refill before emptying the last bottle.' },
  { label: 'Homemade Milk', text: 'Strictly inspect leftover milk before serving; unused milk expires after 24 hours.' },
  { label: 'Ice Cream PAR', text: 'Request vanilla ice cream replenishment as soon as only 1 tub remains in the freezer.' },
  { label: 'Discounts Policy', text: 'Only Senior Citizen (20%) and PWD (20%) discounts are accepted. No other discounts.' },
  { label: 'Order Slip Rule', text: 'Order slips are NOT official receipts. Request an Official Invoice from management if needed.' },
] as const;

export const COMPANY_GUIDE_RULES: Array<{ num: number; title: string; points: string[] }> = [
  {
    num: 1,
    title: 'Barista & Coffee Shop Culture',
    points: [
      'Service with a confident SMILE — an unsmiling barista is not acceptable at Arbiter Coffee Shop.',
      'Greet every customer you encounter and say thank you to every guest leaving the shop.',
      'Know the meaning, origins, and history of Arbiter Coffee Shop.',
    ],
  },
  {
    num: 2,
    title: 'Punctuality & Attendance',
    points: [
      'All team members must arrive on time according to their posted work schedule.',
      'Report immediately to the HQ Group if you cannot arrive on time.',
      'Punch in biometrics and complete your time records regularly.',
      'Submit any schedule-change requests at least one week before the date.',
    ],
  },
  {
    num: 3,
    title: 'Hygiene & Sanitation',
    points: [
      'Always stay well-groomed with clean, tidy hair, nails, and fresh uniform.',
      'Wash and sanitize hands every time you enter the bar or prepare beverages and food.',
    ],
  },
  {
    num: 4,
    title: 'Guest Focus & Noise Control',
    points: [
      'Avoid loud team conversations while guests are inside.',
      'Stay attentive, welcoming, and focused on entertaining and serving customers.',
    ],
  },
  {
    num: 5,
    title: 'Customer Feedback & Incident Reporting',
    points: [
      'Report all customer complaints and compliments to management.',
      'Flag any shop issues or unusual activities promptly.',
    ],
  },
  {
    num: 6,
    title: 'Arbiter Coffee & Japanese Foods',
    points: [
      'Know the concept, menu items, and recipes thoroughly to guide customer orders.',
      'Follow the proper service sequence at all times.',
      'Check unavailable items for the day and new quarterly offerings before assisting guests.',
    ],
  },
  {
    num: 7,
    title: 'Regular & General Cleaning Schedules',
    points: [
      'Toilet cleanliness is strictly monitored throughout operations for customer convenience.',
      'Thoroughly complete all assigned daily and weekly cleaning zones.',
      'Track bar towel refill storage and used-towel disposal areas.',
      'Follow proper garbage disposal and bag replacement procedures at every closing.',
    ],
  },
  {
    num: 8,
    title: 'Bar Refills & Stock Inventory',
    points: [
      'Report coffee bean supply levels and daily lineup regularly in HQ.',
      'Complete daily stock monitoring and monthly inventory to prevent shortages.',
      'Know your PAR stock levels for both regular and peak seasons.',
      'Water refills are available before 4:00 PM — call before emptying the last bottle.',
      'Inspect leftover homemade milk strictly before next-day service; use only within 24 hours.',
      'Request vanilla ice cream when only 1 tub remains in the freezer.',
      'Follow up on restock requests until management confirms the order was placed.',
    ],
  },
  {
    num: 9,
    title: 'Handle with Care',
    points: [
      'Handle all tools, glassware, and equipment gently — specialty gear is limited and difficult to replace.',
    ],
  },
  {
    num: 10,
    title: 'Billing the Customers',
    points: [
      'Double-check all charges twice once orders are served.',
      'Coordinate with the assigned barista cashier before billing out a table.',
      'ORDER SLIPS are not to be issued as receipts — request an Official Invoice from management if a customer insists.',
      'Apply Senior Citizen and PWD discounts properly; no other discounts are accepted.',
      'Always thank guests with a smile as they leave.',
    ],
  },
  {
    num: 11,
    title: 'Confidentiality',
    points: [
      'Never disclose confidential company information — including materials, recipes, financial data, or internal documents — to outside parties.',
    ],
  },
];

export const BARISTA_CAREER = {
  title: 'Barista — Arbiter Coffee Shop',
  location: 'Bagong Bayan 2, Bongabong, Oriental Mindoro',
  summary:
    'We are looking for an engaging, courteous barista passionate about food and beverage preparation and specialty coffee education. You will greet guests, share our Origin of the Day, prepare handcrafted drinks and Japanese-inspired fare, maintain a spotless bar, and grow alongside an energetic team.',
  responsibilities: [
    'Welcome customers, introduce the Origin of the Day and new items, answer questions, and handle orders and billing.',
    'Prepare Japanese Snacks (Starters), rice bowls, noodles, and baked goods; grind, brew, and serve specialty coffee and tea.',
    'Package food and beverages cleanly for take-out and delivery.',
    'Sell coffee and infused beverages while educating guests on brewing methods, natural notes, and origins.',
    'Clean and restock work and dining areas, empty trash, and sanitize tools and equipment.',
    'Continuously learn brewing methods, blends, food preparation, and presentation techniques.',
    'Track inventory and replenish display cases, tables, and behind-the-counter stock.',
    'Collaborate as part of a fun, high-energy team.',
    'Adhere strictly to food safety regulations and quality controls.',
  ],
  requirements: [
    'High school diploma or equivalent.',
    'Experience in food & beverage preparation or customer service preferred.',
    'Willingness to train and continuously learn about food and specialty coffee.',
    'Exceptional listening and communication skills.',
    'Ability to walk, bend, and stand for extended periods.',
    'Availability for peak hours, early mornings, evenings, weekends, and holidays.',
    'Polite, positive, and engaging personality.',
    'Strong commitment to customer satisfaction and service excellence.',
    'Team player who thrives in a fast-paced environment.',
  ],
} as const;

const BEST_SELLER_KEYS = new Set([
  'build over ice',
  'iced matcha latte',
  'indigo',
  'ham & cheese fries',
  'ham and cheese fries',
  'kamaboko',
  'gyudon',
  'karaagedon',
  'spicy tantanmen',
]);

export function isBestSellerProduct(name?: string | null): boolean {
  if (!name) return false;
  const normalized = name.toLowerCase().replace(/\s+/g, ' ').trim();
  return BEST_SELLER_KEYS.has(normalized);
}
