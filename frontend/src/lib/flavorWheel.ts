import type { CoffeeBean, Product } from '@/types/api';

export type FlavorFamilyId =
  | 'floral'
  | 'fruity'
  | 'sour-fermented'
  | 'green-vegetative'
  | 'other'
  | 'roasted'
  | 'spices'
  | 'nutty-cocoa'
  | 'sweet';

export interface FlavorDescriptor {
  label: string;
  color: string;
}

export interface FlavorSubfamily {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  descriptors: FlavorDescriptor[];
  isTerminal?: boolean;
  isCaution?: boolean;
  summary: string;
}

export interface FlavorFamily {
  id: FlavorFamilyId;
  label: string;
  shortLabel: string;
  color: string;
  softBg: string;
  textColor: string;
  tier: 'specialty' | 'extended';
  description: string;
  subfamilies: FlavorSubfamily[];
}

export interface FlavorSelection {
  familyId: FlavorFamilyId;
  subfamilyId?: string;
  descriptor?: string;
}

export interface ClassifiedNote {
  rawNote: string;
  familyId: FlavorFamilyId | null;
  subfamilyId: string | null;
  descriptor: string | null;
}

export interface BeanFlavorAnalysis {
  notes: ClassifiedNote[];
  familyIds: Set<FlavorFamilyId>;
  subfamilyIds: Set<string>;
  primaryFamilyId: FlavorFamilyId | null;
  hasExtendedFamily: boolean;
}

export type BrewStyleId = 'any' | 'pour_over' | 'espresso' | 'milk_craft' | 'cold_brew';
export type ServingTempId = 'any' | 'hot' | 'iced';
export type AcidityLevelId = 'any' | 'bright' | 'balanced' | 'low';
export type MilkPreferenceId = 'any' | 'black' | 'dairy' | 'oat';

export interface CustomerTastePrefs {
  flavor_families?: string[];
  flavor_notes?: string[];
  favorite_roast?: string | null;
  taste_notes?: string | null;
  brew_style?: BrewStyleId | null;
  serving_temp?: ServingTempId | null;
  acidity_level?: AcidityLevelId | null;
  milk_preference?: MilkPreferenceId | null;
}

export const PROCESS_OPTIONS = [
  { id: 'any', label: 'Any Process', hint: 'No preference' },
  { id: 'washed', label: 'Washed', hint: 'Clean, crisp & floral' },
  { id: 'honey', label: 'Honey', hint: 'Balanced & silky sweet' },
  { id: 'natural', label: 'Natural', hint: 'Fruit-forward & jammy' },
] as const;

export const BREW_STYLE_OPTIONS: Array<{ id: BrewStyleId; label: string; hint: string }> = [
  { id: 'any', label: 'Any Method', hint: 'Open to all pours' },
  { id: 'pour_over', label: 'Pour-Over / Filter', hint: 'Delicate single-origin clarity' },
  { id: 'espresso', label: 'Espresso / Black', hint: 'Concentrated crema & structure' },
  { id: 'milk_craft', label: 'Milk-Craft', hint: 'Latte, cortado & flat white' },
  { id: 'cold_brew', label: 'Cold Brew / Infused', hint: 'Smooth chilled extraction' },
];

export const SERVING_TEMP_OPTIONS: Array<{ id: ServingTempId; label: string }> = [
  { id: 'any', label: 'Hot or Iced' },
  { id: 'hot', label: 'Hot' },
  { id: 'iced', label: 'Iced / Over Ice' },
];

export const ACIDITY_OPTIONS: Array<{ id: AcidityLevelId; label: string; hint: string }> = [
  { id: 'any', label: 'Any Acidity', hint: 'No preference' },
  { id: 'bright', label: 'Bright & Lively', hint: 'Citrus, berry & tea-like lift' },
  { id: 'balanced', label: 'Balanced', hint: 'Rounded stone fruit & caramel' },
  { id: 'low', label: 'Low & Smooth', hint: 'Cocoa, nutty & gentle finish' },
];

export const MILK_PREFERENCE_OPTIONS: Array<{ id: MilkPreferenceId; label: string }> = [
  { id: 'any', label: 'Any' },
  { id: 'black', label: 'Black / No Milk' },
  { id: 'dairy', label: 'Whole Dairy' },
  { id: 'oat', label: 'Oat / Plant-Based' },
];

export function hasConfiguredTasteProfile(prefs?: CustomerTastePrefs | Record<string, unknown> | null): boolean {
  if (!prefs) return false;
  const p = prefs as CustomerTastePrefs;
  if (Array.isArray(p.flavor_families) && p.flavor_families.length > 0) return true;
  if (Array.isArray(p.flavor_notes) && p.flavor_notes.length > 0) return true;
  if (typeof p.favorite_roast === 'string' && p.favorite_roast !== '' && p.favorite_roast !== 'any') return true;
  if (typeof p.brew_style === 'string' && p.brew_style !== 'any') return true;
  if (typeof p.serving_temp === 'string' && p.serving_temp !== 'any') return true;
  if (typeof p.acidity_level === 'string' && p.acidity_level !== 'any') return true;
  if (typeof p.milk_preference === 'string' && p.milk_preference !== 'any') return true;
  return false;
}

export const FLAVOR_ATTRIBUTION = 'Inspired by the SCA & World Coffee Research Sensory Lexicon';

// Ordered clockwise from 12 o'clock to match the classic Color Wheel layout and palette
export const FLAVOR_FAMILIES: FlavorFamily[] = [
  {
    id: 'floral',
    label: 'Floral',
    shortLabel: 'Floral',
    color: '#DA0D68',
    softBg: '#fdf2f7',
    textColor: '#a3094d',
    tier: 'specialty',
    description:
      'Delicate aromatic blossoms and fragrant tea notes — prized in light-to-medium single-origin brews.',
    subfamilies: [
      {
        id: 'black-tea',
        label: 'Black Tea',
        shortLabel: 'Black Tea',
        color: '#975E6D',
        isTerminal: true,
        descriptors: [{ label: 'Black Tea', color: '#975E6D' }],
        summary: 'Silky, crisp tea-like finish reminiscent of brewed black tea and bergamot lift.',
      },
      {
        id: 'floral-blossom',
        label: 'Floral',
        shortLabel: 'Floral',
        color: '#E0719C',
        descriptors: [
          { label: 'Chamomile', color: '#F99E1C' },
          { label: 'Rose', color: '#EF5A78' },
          { label: 'Jasmine', color: '#F7F1BD' },
        ],
        summary: 'Perfumed, sweet blossom aromatics noticeable right from the first aroma.',
      },
    ],
  },
  {
    id: 'fruity',
    label: 'Fruity',
    shortLabel: 'Fruity',
    color: '#DA1D23',
    softBg: '#fdf2f3',
    textColor: '#a51419',
    tier: 'specialty',
    description:
      'Sweet, vibrant fruit impressions — common in high-elevation East African and Central American Arabica.',
    subfamilies: [
      {
        id: 'berry',
        label: 'Berry',
        shortLabel: 'Berry',
        color: '#DD4C51',
        descriptors: [
          { label: 'Blackberry', color: '#3E0317' },
          { label: 'Raspberry', color: '#E62969' },
          { label: 'Blueberry', color: '#6569B0' },
          { label: 'Strawberry', color: '#EF2D36' },
        ],
        summary: 'Juicy dark and red berry sweetness, especially lively in natural-process lots.',
      },
      {
        id: 'dried-fruit',
        label: 'Dried Fruit',
        shortLabel: 'Dried',
        color: '#C94A44',
        descriptors: [
          { label: 'Raisin', color: '#B53B54' },
          { label: 'Prune', color: '#A5446F' },
        ],
        summary: 'Concentrated, jammy sweetness reminiscent of sun-dried orchard fruits.',
      },
      {
        id: 'other-fruit',
        label: 'Other Fruit',
        shortLabel: 'Other Fruit',
        color: '#F2684B',
        descriptors: [
          { label: 'Coconut', color: '#D07C36' },
          { label: 'Cherry', color: '#E73451' },
          { label: 'Pomegranate', color: '#E65656' },
          { label: 'Pineapple', color: '#F89A1C' },
          { label: 'Grape', color: '#AEB92C' },
          { label: 'Apple', color: '#4EB849' },
          { label: 'Peach', color: '#F68A5C' },
          { label: 'Pear', color: '#BAA635' },
        ],
        summary: 'Stone fruit, crisp orchard fruit, and tropical notes that shine as the cup cools.',
      },
      {
        id: 'citrus-fruit',
        label: 'Citrus Fruit',
        shortLabel: 'Citrus',
        color: '#F7A128',
        descriptors: [
          { label: 'Grapefruit', color: '#F26355' },
          { label: 'Orange', color: '#E2631E' },
          { label: 'Lemon', color: '#FDE404' },
          { label: 'Lime', color: '#7EB138' },
        ],
        summary: 'Crisp, sparkling citrus brightness that lifts washed specialty coffees.',
      },
    ],
  },
  {
    id: 'sour-fermented',
    label: 'Sour / Fermented',
    shortLabel: 'Sour',
    color: '#EAB400',
    softBg: '#fef9e7',
    textColor: '#8d6c00',
    tier: 'extended',
    description:
      'Ranges from desirable winey fruit fermentation and crisp citric acidity to harsh vinegar-like sourness.',
    subfamilies: [
      {
        id: 'sour',
        label: 'Sour',
        shortLabel: 'Sour',
        color: '#E1C315',
        descriptors: [
          { label: 'Sour Aromatics', color: '#9EA718' },
          { label: 'Acetic Acid', color: '#94A76F' },
          { label: 'Butyric Acid', color: '#D0B24F' },
          { label: 'Isovaleric Acid', color: '#8EB646' },
          { label: 'Citric Acid', color: '#FAEF07' },
          { label: 'Malic Acid', color: '#C1BA07' },
        ],
        summary: 'Citric and malic sparkle brighten specialty cups; sharp acetic or butyric sourness flags defects or under-extraction.',
      },
      {
        id: 'alcohol-fermented',
        label: 'Alcohol / Fermented',
        shortLabel: 'Fermented',
        color: '#B09733',
        descriptors: [
          { label: 'Winey', color: '#8F1C53' },
          { label: 'Whiskey', color: '#B34039' },
          { label: 'Fermented', color: '#BA9232' },
          { label: 'Overripe', color: '#8B6439' },
        ],
        summary: 'Complex wine-like body prized in natural and anaerobic coffees when clean and sweet.',
      },
    ],
  },
  {
    id: 'green-vegetative',
    label: 'Green / Vegetative',
    shortLabel: 'Green',
    color: '#187A2F',
    softBg: '#edf6ef',
    textColor: '#135f25',
    tier: 'extended',
    description:
      'Fresh herbal character can be pleasant in certain Asian or washed lots; raw or beany notes signal under-roasting.',
    subfamilies: [
      {
        id: 'olive-oil',
        label: 'Olive Oil',
        shortLabel: 'Olive Oil',
        color: '#A2B029',
        isTerminal: true,
        descriptors: [{ label: 'Olive Oil', color: '#A2B029' }],
        summary: 'Smooth, green savory oil impression sometimes noted in fresh harvest lots.',
      },
      {
        id: 'raw',
        label: 'Raw',
        shortLabel: 'Raw',
        color: '#718933',
        isTerminal: true,
        isCaution: true,
        descriptors: [{ label: 'Raw', color: '#718933' }],
        summary: 'Unroasted green-bean character indicating under-development during roasting.',
      },
      {
        id: 'green-veg',
        label: 'Green / Vegetative',
        shortLabel: 'Vegetative',
        color: '#3AA255',
        descriptors: [
          { label: 'Under-ripe', color: '#A2BB2B' },
          { label: 'Peapod', color: '#62AA3C' },
          { label: 'Fresh', color: '#03A653' },
          { label: 'Dark Green', color: '#038549' },
          { label: 'Vegetative', color: '#28B44B' },
          { label: 'Hay-like', color: '#A3A830' },
          { label: 'Herb-like', color: '#7AC141' },
        ],
        summary: 'Savory herb notes appear in select origins; grassy or under-ripe tastes indicate incomplete development.',
      },
      {
        id: 'beany',
        label: 'Beany',
        shortLabel: 'Beany',
        color: '#5E9A80',
        isTerminal: true,
        isCaution: true,
        descriptors: [{ label: 'Beany', color: '#5E9A80' }],
        summary: 'Legume-like raw note usually pointing to unripe cherries or an underdeveloped roast.',
      },
    ],
  },
  {
    id: 'other',
    label: 'Other',
    shortLabel: 'Other',
    color: '#0AA3B5',
    softBg: '#eef8fa',
    textColor: '#077481',
    tier: 'extended',
    description:
      'Important quality-control markers used by roasters and baristas to spot aging, moisture damage, or equipment issues.',
    subfamilies: [
      {
        id: 'papery-musty',
        label: 'Papery / Musty',
        shortLabel: 'Papery',
        color: '#9DB2B7',
        isCaution: true,
        descriptors: [
          { label: 'Stale', color: '#8B8C90' },
          { label: 'Cardboard', color: '#BEB276' },
          { label: 'Papery', color: '#E6E2CE' },
          { label: 'Woody', color: '#744E03' },
          { label: 'Moldy/Damp', color: '#A3A36F' },
          { label: 'Musty/Dusty', color: '#C9B583' },
          { label: 'Musty/Earthy', color: '#978847' },
          { label: 'Animalic', color: '#9D977F' },
          { label: 'Meaty Brothy', color: '#CC7B6A' },
          { label: 'Phenolic', color: '#DB646A' },
        ],
        summary: 'Often signals aged green coffee, improper humidity storage, or staling roasted beans.',
      },
      {
        id: 'chemical',
        label: 'Chemical',
        shortLabel: 'Chemical',
        color: '#76C0CB',
        isCaution: true,
        descriptors: [
          { label: 'Bitter', color: '#80A89D' },
          { label: 'Salty', color: '#A8D8EA' },
          { label: 'Medicinal', color: '#7A9BAE' },
          { label: 'Petroleum', color: '#039FB8' },
          { label: 'Skunky', color: '#5E777B' },
          { label: 'Rubber', color: '#120C0C' },
        ],
        summary: 'Unpleasant medicinal, harsh bitter, or rubbery notes caused by water quality, residue, or bean defects.',
      },
    ],
  },
  {
    id: 'roasted',
    label: 'Roasted',
    shortLabel: 'Roasted',
    color: '#C94930',
    softBg: '#fbf1ef',
    textColor: '#983320',
    tier: 'specialty',
    description:
      'Toasty grain, malt, and deep roast character — balanced when sweet, sharp if pushed too dark.',
    subfamilies: [
      {
        id: 'pipe-tobacco',
        label: 'Pipe Tobacco',
        shortLabel: 'Pipe Tob.',
        color: '#CAA465',
        isTerminal: true,
        descriptors: [{ label: 'Pipe Tobacco', color: '#CAA465' }],
        summary: 'Sweet, aromatic cured-leaf nuance occasionally found in full-bodied dark lots.',
      },
      {
        id: 'tobacco',
        label: 'Tobacco',
        shortLabel: 'Tobacco',
        color: '#DFBD7E',
        isTerminal: true,
        descriptors: [{ label: 'Tobacco', color: '#DFBD7E' }],
        summary: 'Warm dried-leaf depth in mature, heavy-bodied origins.',
      },
      {
        id: 'burnt',
        label: 'Burnt',
        shortLabel: 'Burnt',
        color: '#BE8663',
        isCaution: true,
        descriptors: [
          { label: 'Acrid', color: '#B9A449' },
          { label: 'Ashy', color: '#899893' },
          { label: 'Smoky', color: '#A1743B' },
          { label: 'Brown, Roast', color: '#894810' },
        ],
        summary: 'Light smokiness adds depth, while ashy or acrid notes signal over-roasting or over-extraction.',
      },
      {
        id: 'cereal',
        label: 'Cereal',
        shortLabel: 'Cereal',
        color: '#DDAA61',
        descriptors: [
          { label: 'Grain', color: '#B7906F' },
          { label: 'Malt', color: '#EB9D5F' },
        ],
        summary: 'Biscuity, malty toastiness often found in smooth Brazilian coffees.',
      },
    ],
  },
  {
    id: 'spices',
    label: 'Spices',
    shortLabel: 'Spices',
    color: '#AD213E',
    softBg: '#faf0f2',
    textColor: '#81172d',
    tier: 'specialty',
    description:
      'Warm baking spices and subtle aromatic bite that add length and structure to the finish.',
    subfamilies: [
      {
        id: 'pungent',
        label: 'Pungent',
        shortLabel: 'Pungent',
        color: '#794752',
        isTerminal: true,
        descriptors: [{ label: 'Pungent', color: '#794752' }],
        summary: 'Sharp, penetrating aromatic spice lift adding intensity to the cup.',
      },
      {
        id: 'pepper',
        label: 'Pepper',
        shortLabel: 'Pepper',
        color: '#CC3D41',
        isTerminal: true,
        descriptors: [{ label: 'Pepper', color: '#CC3D41' }],
        summary: 'Crisp peppery sparkle adding structure to fuller-bodied origins.',
      },
      {
        id: 'brown-spice',
        label: 'Brown Spice',
        shortLabel: 'Brown Spice',
        color: '#B14D57',
        descriptors: [
          { label: 'Anise', color: '#C78936' },
          { label: 'Nutmeg', color: '#8C292C' },
          { label: 'Cinnamon', color: '#E5762E' },
          { label: 'Clove', color: '#A16C5A' },
        ],
        summary: 'Cozy sweet-spice complexity reminiscent of warm bakery notes.',
      },
    ],
  },
  {
    id: 'nutty-cocoa',
    label: 'Nutty / Cocoa',
    shortLabel: 'Nutty/Cocoa',
    color: '#A87B64',
    softBg: '#f6f2ef',
    textColor: '#6f4e3d',
    tier: 'specialty',
    description:
      'Comforting roasted nuts and smooth chocolate richness — classic crowd-pleasers for espresso and milk drinks.',
    subfamilies: [
      {
        id: 'nutty',
        label: 'Nutty',
        shortLabel: 'Nutty',
        color: '#C78869',
        descriptors: [
          { label: 'Peanuts', color: '#D4AD12' },
          { label: 'Hazelnut', color: '#9D5433' },
          { label: 'Almond', color: '#C89F83' },
        ],
        summary: 'Toasted nut warmth that pairs naturally with steamed milk.',
      },
      {
        id: 'cocoa',
        label: 'Cocoa',
        shortLabel: 'Cocoa',
        color: '#BB764C',
        descriptors: [
          { label: 'Chocolate', color: '#692A19' },
          { label: 'Dark Chocolate', color: '#470604' },
        ],
        summary: 'Velvety bittersweet chocolate and cocoa powder body.',
      },
    ],
  },
  {
    id: 'sweet',
    label: 'Sweet',
    shortLabel: 'Sweet',
    color: '#E65832',
    softBg: '#fdf3f0',
    textColor: '#a93a1c',
    tier: 'specialty',
    description:
      'Natural caramelized sugars developed during roasting — no artificial syrups required.',
    subfamilies: [
      {
        id: 'brown-sugar',
        label: 'Brown Sugar',
        shortLabel: 'Brown Sugar',
        color: '#D45A59',
        descriptors: [
          { label: 'Molasses', color: '#310D0F' },
          { label: 'Maple Syrup', color: '#AE341F' },
          { label: 'Caramelized', color: '#D78823' },
          { label: 'Honey', color: '#DA5C1F' },
        ],
        summary: 'Warm golden sweetness reminiscent of caramel, muscovado, and wildflower honey.',
      },
      {
        id: 'vanilla',
        label: 'Vanilla',
        shortLabel: 'Vanilla',
        color: '#F89A80',
        isTerminal: true,
        descriptors: [{ label: 'Vanilla', color: '#F89A80' }],
        summary: 'Soft, creamy bean sweetness that rounds out medium-roast cups.',
      },
      {
        id: 'vanillin',
        label: 'Vanillin',
        shortLabel: 'Vanillin',
        color: '#F37674',
        isTerminal: true,
        descriptors: [{ label: 'Vanillin', color: '#F37674' }],
        summary: 'Delicate aromatic vanilla-like sweetness found in balanced medium roasts.',
      },
      {
        id: 'overall-sweet',
        label: 'Overall Sweet',
        shortLabel: 'Sweet',
        color: '#E75B68',
        isTerminal: true,
        descriptors: [{ label: 'Overall Sweet', color: '#E75B68' }],
        summary: 'Balanced, clean natural sweetness framing the whole flavor profile.',
      },
      {
        id: 'sweet-aromatics',
        label: 'Sweet Aromatics',
        shortLabel: 'Aromatics',
        color: '#D0545F',
        isTerminal: true,
        descriptors: [{ label: 'Sweet Aromatics', color: '#D0545F' }],
        summary: 'Lifting candy-like or fragrant sugar aroma experienced retronasally and by nose.',
      },
    ],
  },
];

export const ALL_FLAVOR_FAMILIES = FLAVOR_FAMILIES;
export const SPECIALTY_FAMILIES = FLAVOR_FAMILIES.filter((f) => f.tier === 'specialty');

const FAMILY_BY_ID = new Map<FlavorFamilyId, FlavorFamily>(FLAVOR_FAMILIES.map((f) => [f.id, f]));
const SUBFAMILY_BY_ID = new Map<string, { family: FlavorFamily; subfamily: FlavorSubfamily }>();
const DESCRIPTOR_COLOR_MAP = new Map<string, string>();

for (const family of FLAVOR_FAMILIES) {
  for (const subfamily of family.subfamilies) {
    SUBFAMILY_BY_ID.set(subfamily.id, { family, subfamily });
    for (const desc of subfamily.descriptors) {
      DESCRIPTOR_COLOR_MAP.set(desc.label.toLowerCase(), desc.color);
    }
  }
}

export function getFlavorFamily(id: FlavorFamilyId): FlavorFamily | undefined {
  return FAMILY_BY_ID.get(id);
}

export function getFlavorSubfamily(id: string): { family: FlavorFamily; subfamily: FlavorSubfamily } | undefined {
  return SUBFAMILY_BY_ID.get(id);
}

export function getDescriptorColor(descriptorLabel?: string | null, fallback = '#006837'): string {
  if (!descriptorLabel) return fallback;
  return DESCRIPTOR_COLOR_MAP.get(descriptorLabel.trim().toLowerCase()) ?? fallback;
}

export function getContrastTextColor(hex: string): '#111815' | '#ffffff' {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return luminance > 0.42 ? '#111815' : '#ffffff';
}

interface KeywordRule {
  pattern: RegExp;
  familyId: FlavorFamilyId;
  subfamilyId: string;
  descriptor: string;
}

const KEYWORD_RULES: KeywordRule[] = [
  // Floral
  { pattern: /\b(black tea|oolong|green tea|earl grey|bergamot|tea[- ]?like|tea)\b/i, familyId: 'floral', subfamilyId: 'black-tea', descriptor: 'Black Tea' },
  { pattern: /\b(jasmine)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Jasmine' },
  { pattern: /\b(chamomile)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Chamomile' },
  { pattern: /\b(rose|hibiscus|lavender|floral|blossom|flower)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Rose' },
  // Berry
  { pattern: /\b(blackberry|blackberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blackberry' },
  { pattern: /\b(raspberry|raspberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Raspberry' },
  { pattern: /\b(blueberry|blueberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blueberry' },
  { pattern: /\b(strawberry|strawberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Strawberry' },
  { pattern: /\b(blackcurrant|currant|berries|berry|cassis)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blackberry' },
  // Dried fruit
  { pattern: /\b(raisin|raisins|date|dates|fig|figs|dried fruit)\b/i, familyId: 'fruity', subfamilyId: 'dried-fruit', descriptor: 'Raisin' },
  { pattern: /\b(prune|prunes)\b/i, familyId: 'fruity', subfamilyId: 'dried-fruit', descriptor: 'Prune' },
  // Other fruit
  { pattern: /\b(coconut)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Coconut' },
  { pattern: /\b(cherry|cherries)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Cherry' },
  { pattern: /\b(pomegranate|cranberry)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pomegranate' },
  { pattern: /\b(pineapple)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pineapple' },
  { pattern: /\b(grape|grapes)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Grape' },
  { pattern: /\b(apple|apples)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Apple' },
  { pattern: /\b(peach|peaches|apricot|nectarine|stone fruit|plum)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Peach' },
  { pattern: /\b(pear|pears)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pear' },
  { pattern: /\b(kiwi|mango|tropical|guava|passion\s?fruit|papaya|lychee|melon|fruit|fruity)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pineapple' },
  // Citrus
  { pattern: /\b(grapefruit|pomelo)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Grapefruit' },
  { pattern: /\b(orange|tangerine|mandarin|clementine|blood orange)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Orange' },
  { pattern: /\b(lemon|lemony|lemongrass|meyer)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Lemon' },
  { pattern: /\b(lime|calamansi|citrus|citrusy|zest)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Lime' },
  // Sour / Fermented
  { pattern: /\b(butyric)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Butyric Acid' },
  { pattern: /\b(isovaleric)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Isovaleric Acid' },
  { pattern: /\b(citric)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Citric Acid' },
  { pattern: /\b(malic)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Malic Acid' },
  { pattern: /\b(acetic|vinegar)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Acetic Acid' },
  { pattern: /\b(bright acidity|crisp acidity|lively acidity|sparkling acidity|acidity|tart|tangy|sour)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Sour Aromatics' },
  { pattern: /\b(wine[- ]?like|winey|wine|red wine|port)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Winey' },
  { pattern: /\b(whiskey|bourbon barrel|rum|boozy)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Whiskey' },
  { pattern: /\b(overripe)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Overripe' },
  { pattern: /\b(ferment|fermented|anaerobic|funky)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Fermented' },
  // Green / Vegetative
  { pattern: /\b(olive oil)\b/i, familyId: 'green-vegetative', subfamilyId: 'olive-oil', descriptor: 'Olive Oil' },
  { pattern: /\b(raw)\b/i, familyId: 'green-vegetative', subfamilyId: 'raw', descriptor: 'Raw' },
  { pattern: /\b(beany)\b/i, familyId: 'green-vegetative', subfamilyId: 'beany', descriptor: 'Beany' },
  { pattern: /\b(under[- ]?ripe)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Under-ripe' },
  { pattern: /\b(peapod|pea)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Peapod' },
  { pattern: /\b(dark green)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Dark Green' },
  { pattern: /\b(hay[- ]?like|hay)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Hay-like' },
  { pattern: /\b(herb[- ]?like|herbal|herb|mint|thyme|sage|rosemary|basil)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Herb-like' },
  { pattern: /\b(vegetal|vegetative|green|grassy|grass|fresh)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Fresh' },
  // Other / QC
  { pattern: /\b(stale)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Stale' },
  { pattern: /\b(cardboard)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Cardboard' },
  { pattern: /\b(papery|paper)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Papery' },
  { pattern: /\b(woody|cedar|oak|pine|sandalwood)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Woody' },
  { pattern: /\b(moldy|damp)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Moldy/Damp' },
  { pattern: /\b(dusty)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Musty/Dusty' },
  { pattern: /\b(earthy|earth|forest floor|mushroom|musty|soil)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Musty/Earthy' },
  { pattern: /\b(animalic)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Animalic' },
  { pattern: /\b(meaty|brothy|savory|umami)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Meaty Brothy' },
  { pattern: /\b(phenolic)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Phenolic' },
  { pattern: /\b(bitter|bitterness)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Bitter' },
  { pattern: /\b(salty|saline)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Salty' },
  { pattern: /\b(petroleum)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Petroleum' },
  { pattern: /\b(skunky)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Skunky' },
  { pattern: /\b(rubber)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Rubber' },
  { pattern: /\b(medicinal|chemical|metallic)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Medicinal' },
  // Roasted
  { pattern: /\b(pipe tobacco)\b/i, familyId: 'roasted', subfamilyId: 'pipe-tobacco', descriptor: 'Pipe Tobacco' },
  { pattern: /\b(tobacco)\b/i, familyId: 'roasted', subfamilyId: 'tobacco', descriptor: 'Tobacco' },
  { pattern: /\b(acrid)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Acrid' },
  { pattern: /\b(ashy)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Ashy' },
  { pattern: /\b(smoky|smoke|campfire|char)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Smoky' },
  { pattern: /\b(brown,?\s*roast|dark roast|roasted|roast|burnt)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Brown, Roast' },
  { pattern: /\b(malt|malty)\b/i, familyId: 'roasted', subfamilyId: 'cereal', descriptor: 'Malt' },
  { pattern: /\b(grain|cereal|biscuit|toast|toasted|graham|oat|wheat|bread|bready)\b/i, familyId: 'roasted', subfamilyId: 'cereal', descriptor: 'Grain' },
  // Spices
  { pattern: /\b(pungent)\b/i, familyId: 'spices', subfamilyId: 'pungent', descriptor: 'Pungent' },
  { pattern: /\b(pepper|peppery|black pepper|pink pepper)\b/i, familyId: 'spices', subfamilyId: 'pepper', descriptor: 'Pepper' },
  { pattern: /\b(cinnamon)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Cinnamon' },
  { pattern: /\b(nutmeg)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Nutmeg' },
  { pattern: /\b(clove|cloves)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Clove' },
  { pattern: /\b(anise|licorice|star anise|cardamom|allspice|ginger|spice|spices|spicy|spiced|baking spice)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Anise' },
  // Nutty / Cocoa
  { pattern: /\b(hazelnut|praline)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Hazelnut' },
  { pattern: /\b(almond|marzipan)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Almond' },
  { pattern: /\b(peanut|peanuts|walnut|pecan|cashew|macadamia|nut|nuts|nutty|roasted nut)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Peanuts' },
  { pattern: /\b(dark chocolate|bittersweet|baker'?s chocolate)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'cocoa', descriptor: 'Dark Chocolate' },
  { pattern: /\b(chocolate|chocolatey|choco|cocoa|cacao|fudge|brownie|mocha|milk chocolate)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'cocoa', descriptor: 'Chocolate' },
  // Sweet
  { pattern: /\b(caramel|caramelized|butterscotch|toffee)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Caramelized' },
  { pattern: /\b(honey)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Honey' },
  { pattern: /\b(maple)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Maple Syrup' },
  { pattern: /\b(molasses|muscovado|brown sugar|panela|demerara|treacle)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Molasses' },
  { pattern: /\b(vanillin)\b/i, familyId: 'sweet', subfamilyId: 'vanillin', descriptor: 'Vanillin' },
  { pattern: /\b(vanilla|creamy)\b/i, familyId: 'sweet', subfamilyId: 'vanilla', descriptor: 'Vanilla' },
  { pattern: /\b(sweet aromatics)\b/i, familyId: 'sweet', subfamilyId: 'sweet-aromatics', descriptor: 'Sweet Aromatics' },
  { pattern: /\b(semi[- ]?sweet|overall sweet|cane sugar|sugar|syrupy|marshmallow|nougat|sweetness|sweet)\b/i, familyId: 'sweet', subfamilyId: 'overall-sweet', descriptor: 'Overall Sweet' },
];

export function splitTastingNotes(notes?: string | null): string[] {
  if (!notes) return [];
  return notes
    .split(/[,;•]+/)
    .map((n) => n.trim().replace(/\.+$/, '').trim())
    .filter(Boolean);
}

export function classifyTastingNote(rawNote: string): ClassifiedNote {
  const trimmed = rawNote.trim().replace(/\.+$/, '').trim();
  if (!trimmed) {
    return { rawNote: '', familyId: null, subfamilyId: null, descriptor: null };
  }

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(trimmed)) {
      return {
        rawNote: trimmed,
        familyId: rule.familyId,
        subfamilyId: rule.subfamilyId,
        descriptor: rule.descriptor,
      };
    }
  }

  return { rawNote: trimmed, familyId: null, subfamilyId: null, descriptor: null };
}

export function analyzeBeanFlavors(tastingNotes?: string | null): BeanFlavorAnalysis {
  const rawNotes = splitTastingNotes(tastingNotes);
  const notes = rawNotes.map(classifyTastingNote);
  const familyIds = new Set<FlavorFamilyId>();
  const subfamilyIds = new Set<string>();
  const familyFreq = new Map<FlavorFamilyId, number>();
  let hasExtendedFamily = false;

  for (const note of notes) {
    if (note.familyId) {
      familyIds.add(note.familyId);
      familyFreq.set(note.familyId, (familyFreq.get(note.familyId) ?? 0) + 1);
      if (getFlavorFamily(note.familyId)?.tier === 'extended') {
        hasExtendedFamily = true;
      }
    }
    if (note.subfamilyId) {
      subfamilyIds.add(note.subfamilyId);
    }
  }

  let primaryFamilyId: FlavorFamilyId | null = null;
  let maxCount = 0;
  for (const [id, count] of familyFreq.entries()) {
    if (count > maxCount) {
      maxCount = count;
      primaryFamilyId = id;
    }
  }

  return { notes, familyIds, subfamilyIds, primaryFamilyId, hasExtendedFamily };
}

export function beanMatchesFlavorSelection(
  bean: Pick<CoffeeBean, 'tasting_notes'>,
  selection: FlavorSelection | null,
): boolean {
  if (!selection) return true;
  const analysis = analyzeBeanFlavors(bean.tasting_notes);
  const rawLower = (bean.tasting_notes ?? '').toLowerCase();

  if (selection.descriptor) {
    const targetLower = selection.descriptor.toLowerCase();
    if (rawLower.includes(targetLower)) return true;
    return analysis.notes.some(
      (n) =>
        n.descriptor?.toLowerCase() === targetLower ||
        (selection.subfamilyId &&
          n.subfamilyId === selection.subfamilyId &&
          n.rawNote.toLowerCase().includes(targetLower)),
    );
  }

  if (selection.subfamilyId) {
    return analysis.subfamilyIds.has(selection.subfamilyId);
  }

  return analysis.familyIds.has(selection.familyId);
}

export function countBeansByFlavor(beans: CoffeeBean[]): {
  byFamily: Record<FlavorFamilyId, number>;
  bySubfamily: Record<string, number>;
} {
  const byFamily: Record<FlavorFamilyId, number> = {
    floral: 0,
    fruity: 0,
    'sour-fermented': 0,
    'green-vegetative': 0,
    other: 0,
    roasted: 0,
    spices: 0,
    'nutty-cocoa': 0,
    sweet: 0,
  };
  const bySubfamily: Record<string, number> = {};

  for (const bean of beans) {
    const analysis = analyzeBeanFlavors(bean.tasting_notes);
    for (const famId of analysis.familyIds) {
      byFamily[famId] = (byFamily[famId] ?? 0) + 1;
    }
    for (const subId of analysis.subfamilyIds) {
      bySubfamily[subId] = (bySubfamily[subId] ?? 0) + 1;
    }
  }

  return { byFamily, bySubfamily };
}

export function hasNoteInString(current: string, note: string): boolean {
  const target = note.trim().toLowerCase();
  return splitTastingNotes(current).some((n) => n.toLowerCase() === target);
}

export function toggleNoteInString(current: string, note: string): string {
  const cleanNote = note.trim();
  if (!cleanNote) return current;
  const target = cleanNote.toLowerCase();
  const list = splitTastingNotes(current);
  const exists = list.some((n) => n.toLowerCase() === target);
  const next = exists ? list.filter((n) => n.toLowerCase() !== target) : [...list, cleanNote];
  return next.join(', ');
}

export function scoreBeanAgainstTastePreferences(
  bean: CoffeeBean,
  prefs: CustomerTastePrefs,
): { score: number; matchPercent: number; matchedLabels: string[] } {
  const analysis = analyzeBeanFlavors(bean.tasting_notes);
  const familySet = new Set((prefs.flavor_families ?? []) as FlavorFamilyId[]);
  const noteList = (prefs.flavor_notes ?? []).map((n) => n.trim()).filter(Boolean);
  const rawLower = (bean.tasting_notes ?? '').toLowerCase();
  const processLower = (bean.processing_method ?? '').toLowerCase();
  const elevationNum = bean.elevation ? parseInt(bean.elevation.replace(/\D+/g, ''), 10) || 0 : 0;

  let score = 0;
  let maxPossible = 0;
  const matchedLabels: string[] = [];

  for (const famId of familySet) {
    maxPossible += 20;
    if (analysis.familyIds.has(famId)) {
      score += 20;
      const fam = getFlavorFamily(famId);
      if (fam) matchedLabels.push(fam.label);
    }
  }

  for (const note of noteList) {
    maxPossible += 12;
    const lower = note.toLowerCase();
    const matched =
      rawLower.includes(lower) ||
      analysis.notes.some((n) => n.descriptor?.toLowerCase() === lower);
    if (matched) {
      score += 12;
      if (!matchedLabels.includes(note)) matchedLabels.push(note);
    }
  }

  if (prefs.favorite_roast && prefs.favorite_roast !== 'any') {
    maxPossible += 15;
    if (processLower.includes(prefs.favorite_roast.toLowerCase())) {
      score += 15;
      matchedLabels.push(`${bean.processing_method} Process`);
    }
  }

  if (prefs.acidity_level && prefs.acidity_level !== 'any') {
    maxPossible += 10;
    const acidityMatch =
      prefs.acidity_level === 'bright'
        ? processLower.includes('washed') ||
          rawLower.includes('citrus') ||
          rawLower.includes('berry') ||
          rawLower.includes('floral') ||
          elevationNum >= 1500
        : prefs.acidity_level === 'balanced'
          ? processLower.includes('honey') ||
            rawLower.includes('caramel') ||
            rawLower.includes('stone') ||
            rawLower.includes('sweet')
          : processLower.includes('natural') ||
            rawLower.includes('cocoa') ||
            rawLower.includes('chocolate') ||
            rawLower.includes('nutty') ||
            rawLower.includes('earthy') ||
            rawLower.includes('roast');
    if (acidityMatch) {
      score += 10;
      const label = ACIDITY_OPTIONS.find((a) => a.id === prefs.acidity_level)?.label;
      if (label && !matchedLabels.includes(label)) matchedLabels.push(label);
    }
  }

  const matchPercent =
    score > 0 ? Math.min(99, Math.max(45, Math.round((score / Math.max(20, maxPossible)) * 100))) : 0;

  return { score, matchPercent, matchedLabels };
}

export function scoreProductAgainstTastePreferences(
  product: Pick<Product, 'name' | 'description' | 'category'>,
  prefs: CustomerTastePrefs,
): { score: number; matchedLabels: string[] } {
  const haystack = `${product.name ?? ''} ${product.description ?? ''} ${product.category?.name ?? ''}`.toLowerCase();
  let score = 0;
  const matchedLabels: string[] = [];

  if (prefs.brew_style && prefs.brew_style !== 'any') {
    const ok =
      prefs.brew_style === 'pour_over'
        ? /pour|v60|filter|single origin|hand/.test(haystack)
        : prefs.brew_style === 'espresso'
          ? /espresso|americano|long black|cortado/.test(haystack)
          : prefs.brew_style === 'milk_craft'
            ? /latte|cappuccino|flat white|mocha|spanish/.test(haystack)
            : /cold brew|infused|tonic|flash/.test(haystack);
    if (ok) {
      score += 20;
      const label = BREW_STYLE_OPTIONS.find((b) => b.id === prefs.brew_style)?.label;
      if (label) matchedLabels.push(label);
    }
  }

  if (prefs.serving_temp && prefs.serving_temp !== 'any') {
    const ok =
      prefs.serving_temp === 'iced'
        ? /iced|cold|over ice/.test(haystack)
        : /hot|espresso|pour/.test(haystack);
    if (ok) {
      score += 12;
      matchedLabels.push(prefs.serving_temp === 'iced' ? 'Iced' : 'Hot');
    }
  }

  if (prefs.milk_preference && prefs.milk_preference !== 'any') {
    const ok =
      prefs.milk_preference === 'black'
        ? /americano|espresso|cold brew|pour|long black|black/.test(haystack)
        : prefs.milk_preference === 'oat'
          ? /oat|latte|matcha/.test(haystack)
          : /latte|cappuccino|cortado|flat white/.test(haystack);
    if (ok) score += 10;
  }

  for (const famId of (prefs.flavor_families ?? []) as FlavorFamilyId[]) {
    const fam = getFlavorFamily(famId);
    if (!fam) continue;
    const hit = fam.subfamilies.some(
      (sub) =>
        haystack.includes(sub.label.toLowerCase()) ||
        sub.descriptors.some((d) => haystack.includes(d.label.toLowerCase())),
    );
    if (hit) {
      score += 15;
      if (!matchedLabels.includes(fam.label)) matchedLabels.push(fam.label);
    }
  }

  for (const note of prefs.flavor_notes ?? []) {
    const lower = note.trim().toLowerCase();
    if (lower && haystack.includes(lower)) {
      score += 10;
      if (!matchedLabels.includes(note)) matchedLabels.push(note);
    }
  }

  return { score, matchedLabels };
}

export const HOW_TO_TASTE_STEPS = [
  {
    step: 1,
    title: 'Start at the Core',
    description:
      'Take your first sip before naming specifics. Ask: does this cup lean Fruity, Floral, Sweet, Nutty/Cocoa, Spices, or Roasted?',
  },
  {
    step: 2,
    title: 'Move Outward',
    description:
      'Narrow your impression one ring at a time — for example: Fruity → Citrus Fruit → Lemon, or Nutty/Cocoa → Cocoa → Dark Chocolate.',
  },
  {
    step: 3,
    title: 'Taste as It Cools',
    description:
      'Hot liquid hides sweetness and delicate fruit. Because Arbiter uses no artificial syrups, notice how natural notes open up as the cup turns warm.',
  },
] as const;

export const PROCESS_FLAVOR_GUIDE = [
  {
    name: 'Washed',
    badge: 'Clean & Crisp',
    families: 'Floral · Citrus · Tea-like',
    summary: 'Cherries are depulped and washed before drying, showcasing pure origin acidity and delicate florals.',
  },
  {
    name: 'Honey',
    badge: 'Balanced & Silky',
    families: 'Brown Sugar · Stone Fruit · Sweet',
    summary: 'Some sweet fruit mucilage stays on the bean while drying for round sweetness and smooth body.',
  },
  {
    name: 'Natural',
    badge: 'Bold & Jammy',
    families: 'Berry · Tropical · Winey',
    summary: 'Dried whole inside the coffee cherry for intense fruit aromatics, syrupy body, and lingering sweetness.',
  },
] as const;

export const BARISTA_DEFECT_DIAGNOSTICS = [
  {
    note: 'Sharp Sour / Under-ripe',
    family: 'Sour / Green',
    cause: 'Under-extraction or too-low brew temperature.',
    fix: 'Grind slightly finer, increase brew temp by 1–2°C, or extend espresso yield slightly.',
  },
  {
    note: 'Harsh Bitter / Ashy / Burnt',
    family: 'Roasted / Chemical',
    cause: 'Over-extraction, channeling, or overly hot brew water.',
    fix: 'Coarsen grind slightly, shorten contact/shot time, and check tamp level and water temp.',
  },
  {
    note: 'Papery / Cardboard / Stale',
    family: 'Other / QC',
    cause: 'Aged roasted beans, oxygen exposure, or humid storage.',
    fix: 'Rotate FIFO stock, check bag degassing valves & seal, and dial in a fresh roast batch.',
  },
  {
    note: 'Medicinal / Rubber / Chemical',
    family: 'Other / QC',
    cause: 'Backflush residue, poor filter water, or bean defect.',
    fix: 'Flush grouphead & steam wand, test TDS/water filtration, and escalate green/roast defect.',
  },
] as const;

export const BARISTA_GUEST_SCRIPT = [
  {
    step: 'Anchor',
    prompt: '“Today on bar we’re serving [Origin] — it’s a [Process] lot from [Elevation].”',
  },
  {
    step: 'Bridge',
    prompt: '“If you usually enjoy [chocolate / fruity / tea-like] cups, you’ll notice [2 key notes] naturally — no syrups needed.”',
  },
  {
    step: 'Invite',
    prompt: '“Try a sip hot, then again once it cools a bit — let me know which note pops for you!”',
  },
] as const;
