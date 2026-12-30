import type { CoffeeBean } from '@/types/api';

export type FlavorFamilyId =
  | 'fruity'
  | 'floral'
  | 'sweet'
  | 'nutty-cocoa'
  | 'spices'
  | 'roasted'
  | 'sour-fermented'
  | 'green-vegetative'
  | 'other';

export interface FlavorSubfamily {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  descriptors: string[];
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

export interface CustomerTastePrefs {
  flavor_families?: string[];
  flavor_notes?: string[];
  favorite_roast?: string | null;
  taste_notes?: string | null;
}

export const FLAVOR_ATTRIBUTION = 'Inspired by the SCA & World Coffee Research Sensory Lexicon';

export const FLAVOR_FAMILIES: FlavorFamily[] = [
  {
    id: 'fruity',
    label: 'Fruity',
    shortLabel: 'Fruity',
    color: '#c83e4d',
    softBg: '#fdf2f3',
    textColor: '#9f2a37',
    tier: 'specialty',
    description:
      'Sweet, vibrant fruit impressions — common in high-elevation East African and Central American Arabica.',
    subfamilies: [
      {
        id: 'berry',
        label: 'Berry',
        shortLabel: 'Berry',
        color: '#b83254',
        descriptors: ['Blackberry', 'Raspberry', 'Blueberry', 'Strawberry'],
        summary: 'Juicy dark and red berry sweetness, especially lively in natural-process lots.',
      },
      {
        id: 'citrus-fruit',
        label: 'Citrus Fruit',
        shortLabel: 'Citrus',
        color: '#e08e26',
        descriptors: ['Grapefruit', 'Orange', 'Lemon', 'Lime'],
        summary: 'Crisp, sparkling citrus brightness that lifts washed specialty coffees.',
      },
      {
        id: 'dried-fruit',
        label: 'Dried Fruit',
        shortLabel: 'Dried',
        color: '#a3483f',
        descriptors: ['Raisin', 'Prune'],
        summary: 'Concentrated, jammy sweetness reminiscent of sun-dried orchard fruits.',
      },
      {
        id: 'other-fruit',
        label: 'Other Fruit',
        shortLabel: 'Orchard',
        color: '#d9534f',
        descriptors: ['Cherry', 'Pineapple', 'Apple', 'Peach', 'Pear', 'Coconut', 'Grape', 'Pomegranate'],
        summary: 'Stone fruit, crisp orchard fruit, and tropical notes that shine as the cup cools.',
      },
    ],
  },
  {
    id: 'floral',
    label: 'Floral',
    shortLabel: 'Floral',
    color: '#c25283',
    softBg: '#fdf2f7',
    textColor: '#9a3562',
    tier: 'specialty',
    description:
      'Delicate aromatic blossoms and fragrant tea notes — prized in light-to-medium single-origin brews.',
    subfamilies: [
      {
        id: 'black-tea',
        label: 'Black Tea',
        shortLabel: 'Tea',
        color: '#a85d4c',
        descriptors: ['Black Tea', 'Earl Grey', 'Bergamot'],
        summary: 'Silky, crisp tea-like finish with aromatic bergamot lift.',
      },
      {
        id: 'floral-blossom',
        label: 'Floral',
        shortLabel: 'Blossom',
        color: '#cf6494',
        descriptors: ['Jasmine', 'Chamomile', 'Rose'],
        summary: 'Perfumed, sweet blossom aromatics noticeable right from the first aroma.',
      },
    ],
  },
  {
    id: 'sweet',
    label: 'Sweet',
    shortLabel: 'Sweet',
    color: '#d97724',
    softBg: '#fef6ee',
    textColor: '#a35111',
    tier: 'specialty',
    description:
      'Natural caramelized sugars developed during roasting — zero artificial syrups required.',
    subfamilies: [
      {
        id: 'brown-sugar',
        label: 'Brown Sugar',
        shortLabel: 'Sugar',
        color: '#c46a1d',
        descriptors: ['Caramelized', 'Honey', 'Maple Syrup', 'Molasses'],
        summary: 'Warm golden sweetness reminiscent of caramel, muscovado, and wildflower honey.',
      },
      {
        id: 'vanilla',
        label: 'Vanilla',
        shortLabel: 'Vanilla',
        color: '#e09a43',
        descriptors: ['Vanilla', 'Vanillin'],
        summary: 'Soft, creamy bean sweetness that rounds out medium-roast cups.',
      },
      {
        id: 'overall-sweet',
        label: 'Sweet Aromatics',
        shortLabel: 'Sweet',
        color: '#d4822e',
        descriptors: ['Overall Sweet', 'Cane Sugar'],
        summary: 'Balanced, clean natural sweetness framing the whole flavor profile.',
      },
    ],
  },
  {
    id: 'nutty-cocoa',
    label: 'Nutty / Cocoa',
    shortLabel: 'Cocoa',
    color: '#7c4d32',
    softBg: '#f7f1ed',
    textColor: '#5c3621',
    tier: 'specialty',
    description:
      'Comforting roasted nuts and smooth chocolate richness — classic crowd-pleasers for espresso and milk drinks.',
    subfamilies: [
      {
        id: 'cocoa',
        label: 'Cocoa',
        shortLabel: 'Cocoa',
        color: '#6b3f27',
        descriptors: ['Chocolate', 'Dark Chocolate', 'Cocoa'],
        summary: 'Velvety bittersweet chocolate and cocoa powder body.',
      },
      {
        id: 'nutty',
        label: 'Nutty',
        shortLabel: 'Nutty',
        color: '#9c6c46',
        descriptors: ['Hazelnut', 'Almond', 'Peanuts'],
        summary: 'Toasted nut warmth that pairs naturally with steamed milk.',
      },
    ],
  },
  {
    id: 'spices',
    label: 'Spices',
    shortLabel: 'Spices',
    color: '#a93b3b',
    softBg: '#fbf1f1',
    textColor: '#7f2626',
    tier: 'specialty',
    description:
      'Warm baking spices and subtle aromatic bite that add length and structure to the finish.',
    subfamilies: [
      {
        id: 'brown-spice',
        label: 'Brown Spice',
        shortLabel: 'Baking',
        color: '#9c4a32',
        descriptors: ['Cinnamon', 'Nutmeg', 'Clove', 'Anise'],
        summary: 'Cozy sweet-spice complexity reminiscent of warm bakery notes.',
      },
      {
        id: 'pepper-pungent',
        label: 'Pepper & Pungent',
        shortLabel: 'Pepper',
        color: '#b04848',
        descriptors: ['Pepper', 'Pungent'],
        summary: 'Gentle peppery lift adding sparkle to fuller-bodied origins.',
      },
    ],
  },
  {
    id: 'roasted',
    label: 'Roasted',
    shortLabel: 'Roasted',
    color: '#5d473a',
    softBg: '#f4f1ef',
    textColor: '#423228',
    tier: 'specialty',
    description:
      'Toasty grain, malt, and deep roast character — balanced when sweet, sharp if pushed too dark.',
    subfamilies: [
      {
        id: 'cereal',
        label: 'Cereal',
        shortLabel: 'Cereal',
        color: '#8c6d53',
        descriptors: ['Malt', 'Grain'],
        summary: 'Biscuity, malty toastiness often found in smooth Brazilian coffees.',
      },
      {
        id: 'tobacco',
        label: 'Tobacco',
        shortLabel: 'Tobacco',
        color: '#6e5645',
        descriptors: ['Tobacco', 'Pipe Tobacco'],
        summary: 'Aromatic sweet-dried leaf depth in mature, full-bodied origins.',
      },
      {
        id: 'burnt',
        label: 'Roast Intensity',
        shortLabel: 'Smoky',
        color: '#46372e',
        descriptors: ['Smoky', 'Brown Roast', 'Ashy', 'Acrid'],
        isCaution: true,
        summary: 'Light smokiness adds depth, while ashy or acrid notes signal over-roasting or over-extraction.',
      },
    ],
  },
  {
    id: 'sour-fermented',
    label: 'Sour / Fermented',
    shortLabel: 'Ferment',
    color: '#b89b1e',
    softBg: '#faf7e8',
    textColor: '#7c670d',
    tier: 'extended',
    description:
      'Ranges from desirable winey fruit fermentation and crisp citric acidity to harsh vinegar-like sourness.',
    subfamilies: [
      {
        id: 'sour',
        label: 'Bright Acidity & Sour',
        shortLabel: 'Acidity',
        color: '#c7a92a',
        descriptors: ['Citric Acid', 'Malic Acid', 'Sour Aromatics', 'Acetic Acid'],
        summary: 'Citric and malic sparkle brighten specialty cups; sharp sourness suggests under-extraction.',
      },
      {
        id: 'alcohol-fermented',
        label: 'Winey & Fermented',
        shortLabel: 'Winey',
        color: '#9e7f1b',
        descriptors: ['Winey', 'Whiskey', 'Fermented', 'Overripe'],
        summary: 'Complex wine-like body prized in natural and anaerobic coffees when clean and sweet.',
      },
    ],
  },
  {
    id: 'green-vegetative',
    label: 'Green / Vegetative',
    shortLabel: 'Herbal',
    color: '#3f7d44',
    softBg: '#eef6ef',
    textColor: '#28562c',
    tier: 'extended',
    description:
      'Fresh herbal character can be pleasant in certain Asian or washed lots; raw or beany notes signal under-roasting.',
    subfamilies: [
      {
        id: 'green-veg',
        label: 'Herb & Vegetative',
        shortLabel: 'Herb',
        color: '#488d4e',
        descriptors: ['Herb-like', 'Fresh', 'Peapod', 'Hay-like', 'Under-ripe'],
        summary: 'Savory herb notes appear in select origins; grassy or under-ripe tastes indicate incomplete development.',
      },
      {
        id: 'raw-beany',
        label: 'Raw & Beany',
        shortLabel: 'Raw',
        color: '#346638',
        descriptors: ['Olive Oil', 'Raw', 'Beany'],
        isCaution: true,
        summary: 'Usually points to under-roasted beans or unripe cherry harvesting during QC cupping.',
      },
    ],
  },
  {
    id: 'other',
    label: 'Other / QC Defects',
    shortLabel: 'Defects',
    color: '#64748b',
    softBg: '#f1f5f9',
    textColor: '#334155',
    tier: 'extended',
    description:
      'Important quality-control markers used by roasters and baristas to spot aging, moisture damage, or equipment issues.',
    subfamilies: [
      {
        id: 'papery-musty',
        label: 'Papery / Musty',
        shortLabel: 'Stale',
        color: '#738296',
        descriptors: ['Woody', 'Papery', 'Cardboard', 'Stale', 'Moldy/Damp', 'Musty/Earthy'],
        isCaution: true,
        summary: 'Often signals aged green coffee, improper humidity storage, or staling roasted beans.',
      },
      {
        id: 'chemical',
        label: 'Chemical / Off-Notes',
        shortLabel: 'Chem',
        color: '#526072',
        descriptors: ['Bitter', 'Salty', 'Medicinal', 'Rubber', 'Phenolic'],
        isCaution: true,
        summary: 'Unpleasant medicinal or harsh bitter notes caused by water quality, residue, or bean defects.',
      },
    ],
  },
];

export const ALL_FLAVOR_FAMILIES = FLAVOR_FAMILIES;
export const SPECIALTY_FAMILIES = FLAVOR_FAMILIES.filter((f) => f.tier === 'specialty');

const FAMILY_BY_ID = new Map<FlavorFamilyId, FlavorFamily>(FLAVOR_FAMILIES.map((f) => [f.id, f]));
const SUBFAMILY_BY_ID = new Map<string, { family: FlavorFamily; subfamily: FlavorSubfamily }>();
for (const family of FLAVOR_FAMILIES) {
  for (const subfamily of family.subfamilies) {
    SUBFAMILY_BY_ID.set(subfamily.id, { family, subfamily });
  }
}

export function getFlavorFamily(id: FlavorFamilyId): FlavorFamily | undefined {
  return FAMILY_BY_ID.get(id);
}

export function getFlavorSubfamily(id: string): { family: FlavorFamily; subfamily: FlavorSubfamily } | undefined {
  return SUBFAMILY_BY_ID.get(id);
}

interface KeywordRule {
  pattern: RegExp;
  familyId: FlavorFamilyId;
  subfamilyId: string;
  descriptor: string;
}

const KEYWORD_RULES: KeywordRule[] = [
  // Berry
  { pattern: /\b(blackberry|blackberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blackberry' },
  { pattern: /\b(raspberry|raspberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Raspberry' },
  { pattern: /\b(blueberry|blueberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blueberry' },
  { pattern: /\b(strawberry|strawberries)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Strawberry' },
  { pattern: /\b(blackcurrant|currant|berries|berry|cassis)\b/i, familyId: 'fruity', subfamilyId: 'berry', descriptor: 'Blackberry' },
  // Citrus
  { pattern: /\b(grapefruit|pomelo)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Grapefruit' },
  { pattern: /\b(orange|tangerine|mandarin|clementine|blood orange)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Orange' },
  { pattern: /\b(lemon|lemony|lemongrass|meyer)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Lemon' },
  { pattern: /\b(lime|calamansi|citrus|citrusy|zest)\b/i, familyId: 'fruity', subfamilyId: 'citrus-fruit', descriptor: 'Lime' },
  // Dried fruit
  { pattern: /\b(raisin|raisins|date|dates|fig|figs|dried fruit)\b/i, familyId: 'fruity', subfamilyId: 'dried-fruit', descriptor: 'Raisin' },
  { pattern: /\b(prune|prunes)\b/i, familyId: 'fruity', subfamilyId: 'dried-fruit', descriptor: 'Prune' },
  // Other fruit
  { pattern: /\b(cherry|cherries)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Cherry' },
  { pattern: /\b(pineapple)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pineapple' },
  { pattern: /\b(apple|apples)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Apple' },
  { pattern: /\b(peach|peaches|apricot|nectarine|stone fruit|plum)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Peach' },
  { pattern: /\b(pear|pears)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pear' },
  { pattern: /\b(coconut)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Coconut' },
  { pattern: /\b(grape|grapes)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Grape' },
  { pattern: /\b(pomegranate|cranberry)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pomegranate' },
  { pattern: /\b(kiwi|mango|tropical|guava|passion\s?fruit|papaya|lychee|melon|fruit|fruity)\b/i, familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pineapple' },
  // Floral
  { pattern: /\b(black tea|oolong|green tea|tea[- ]?like|tea)\b/i, familyId: 'floral', subfamilyId: 'black-tea', descriptor: 'Black Tea' },
  { pattern: /\b(earl grey)\b/i, familyId: 'floral', subfamilyId: 'black-tea', descriptor: 'Earl Grey' },
  { pattern: /\b(bergamot)\b/i, familyId: 'floral', subfamilyId: 'black-tea', descriptor: 'Bergamot' },
  { pattern: /\b(jasmine)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Jasmine' },
  { pattern: /\b(chamomile)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Chamomile' },
  { pattern: /\b(rose|hibiscus|lavender|floral|blossom|flower)\b/i, familyId: 'floral', subfamilyId: 'floral-blossom', descriptor: 'Rose' },
  // Sweet
  { pattern: /\b(caramel|caramelized|butterscotch|toffee)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Caramelized' },
  { pattern: /\b(honey)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Honey' },
  { pattern: /\b(maple)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Maple Syrup' },
  { pattern: /\b(molasses|muscovado|brown sugar|panela|demerara|treacle)\b/i, familyId: 'sweet', subfamilyId: 'brown-sugar', descriptor: 'Molasses' },
  { pattern: /\b(vanillin)\b/i, familyId: 'sweet', subfamilyId: 'vanilla', descriptor: 'Vanillin' },
  { pattern: /\b(vanilla|creamy)\b/i, familyId: 'sweet', subfamilyId: 'vanilla', descriptor: 'Vanilla' },
  { pattern: /\b(cane sugar|sugar|syrupy|marshmallow|nougat)\b/i, familyId: 'sweet', subfamilyId: 'overall-sweet', descriptor: 'Cane Sugar' },
  { pattern: /\b(semi[- ]?sweet|overall sweet|sweetness|sweet)\b/i, familyId: 'sweet', subfamilyId: 'overall-sweet', descriptor: 'Overall Sweet' },
  // Nutty / Cocoa
  { pattern: /\b(dark chocolate|bittersweet|baker'?s chocolate)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'cocoa', descriptor: 'Dark Chocolate' },
  { pattern: /\b(chocolate|chocolatey|choco|milk chocolate)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'cocoa', descriptor: 'Chocolate' },
  { pattern: /\b(cocoa|cacao|fudge|brownie|mocha)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'cocoa', descriptor: 'Cocoa' },
  { pattern: /\b(hazelnut|praline)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Hazelnut' },
  { pattern: /\b(almond|marzipan)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Almond' },
  { pattern: /\b(peanut|walnut|pecan|cashew|macadamia|nut|nuts|nutty|roasted nut)\b/i, familyId: 'nutty-cocoa', subfamilyId: 'nutty', descriptor: 'Peanuts' },
  // Spices
  { pattern: /\b(cinnamon)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Cinnamon' },
  { pattern: /\b(nutmeg)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Nutmeg' },
  { pattern: /\b(clove|cloves)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Clove' },
  { pattern: /\b(anise|licorice|star anise|cardamom|allspice|ginger|spice|spices|spicy|spiced|baking spice)\b/i, familyId: 'spices', subfamilyId: 'brown-spice', descriptor: 'Anise' },
  { pattern: /\b(pepper|peppery|black pepper|pink pepper)\b/i, familyId: 'spices', subfamilyId: 'pepper-pungent', descriptor: 'Pepper' },
  { pattern: /\b(pungent)\b/i, familyId: 'spices', subfamilyId: 'pepper-pungent', descriptor: 'Pungent' },
  // Roasted
  { pattern: /\b(malt|malty)\b/i, familyId: 'roasted', subfamilyId: 'cereal', descriptor: 'Malt' },
  { pattern: /\b(grain|cereal|biscuit|toast|toasted|graham|oat|wheat|bread|bready)\b/i, familyId: 'roasted', subfamilyId: 'cereal', descriptor: 'Grain' },
  { pattern: /\b(pipe tobacco|tobacco)\b/i, familyId: 'roasted', subfamilyId: 'tobacco', descriptor: 'Tobacco' },
  { pattern: /\b(smoky|smoke|campfire|char)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Smoky' },
  { pattern: /\b(brown roast|dark roast|roasted|roast|ashy|acrid|burnt)\b/i, familyId: 'roasted', subfamilyId: 'burnt', descriptor: 'Brown Roast' },
  // Sour / Fermented
  { pattern: /\b(citric)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Citric Acid' },
  { pattern: /\b(malic)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Malic Acid' },
  { pattern: /\b(acetic|vinegar)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Acetic Acid' },
  { pattern: /\b(bright acidity|crisp acidity|lively acidity|sparkling acidity|acidity|tart|tangy|sour)\b/i, familyId: 'sour-fermented', subfamilyId: 'sour', descriptor: 'Sour Aromatics' },
  { pattern: /\b(wine[- ]?like|winey|wine|red wine|port)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Winey' },
  { pattern: /\b(whiskey|bourbon barrel|rum|boozy)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Whiskey' },
  { pattern: /\b(ferment|fermented|anaerobic|funky|overripe)\b/i, familyId: 'sour-fermented', subfamilyId: 'alcohol-fermented', descriptor: 'Fermented' },
  // Green / Vegetative
  { pattern: /\b(herb[- ]?like|herbal|herb|mint|thyme|sage|rosemary|basil)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Herb-like' },
  { pattern: /\b(peapod|pea|vegetal|vegetative|green|grassy|grass|hay[- ]?like|hay|fresh|under[- ]?ripe)\b/i, familyId: 'green-vegetative', subfamilyId: 'green-veg', descriptor: 'Fresh' },
  { pattern: /\b(olive oil|raw|beany)\b/i, familyId: 'green-vegetative', subfamilyId: 'raw-beany', descriptor: 'Raw' },
  // Other / QC Defects
  { pattern: /\b(woody|cedar|oak|pine|sandalwood)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Woody' },
  { pattern: /\b(papery|cardboard|stale|paper)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Papery' },
  { pattern: /\b(earthy|earth|forest floor|mushroom|musty|moldy|damp|soil)\b/i, familyId: 'other', subfamilyId: 'papery-musty', descriptor: 'Musty/Earthy' },
  { pattern: /\b(bitter|bitterness)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Bitter' },
  { pattern: /\b(salty|medicinal|rubber|phenolic|chemical|metallic)\b/i, familyId: 'other', subfamilyId: 'chemical', descriptor: 'Medicinal' },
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
    fruity: 0,
    floral: 0,
    sweet: 0,
    'nutty-cocoa': 0,
    spices: 0,
    roasted: 0,
    'sour-fermented': 0,
    'green-vegetative': 0,
    other: 0,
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
): { score: number; matchedLabels: string[] } {
  const analysis = analyzeBeanFlavors(bean.tasting_notes);
  const familySet = new Set((prefs.flavor_families ?? []) as FlavorFamilyId[]);
  const noteList = (prefs.flavor_notes ?? []).map((n) => n.trim()).filter(Boolean);
  const rawLower = (bean.tasting_notes ?? '').toLowerCase();
  let score = 0;
  const matchedLabels: string[] = [];

  for (const famId of familySet) {
    if (analysis.familyIds.has(famId)) {
      score += 20;
      const fam = getFlavorFamily(famId);
      if (fam) matchedLabels.push(fam.label);
    }
  }

  for (const note of noteList) {
    const lower = note.toLowerCase();
    const matched =
      rawLower.includes(lower) ||
      analysis.notes.some((n) => n.descriptor?.toLowerCase() === lower);
    if (matched) {
      score += 12;
      if (!matchedLabels.includes(note)) matchedLabels.push(note);
    }
  }

  if (
    prefs.favorite_roast &&
    prefs.favorite_roast !== 'any' &&
    bean.processing_method &&
    bean.processing_method.toLowerCase().includes(prefs.favorite_roast.toLowerCase())
  ) {
    score += 15;
    matchedLabels.push(`${bean.processing_method} Process`);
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
      'Hot liquid hides sweetness and delicate fruit. Because Arbiter uses zero artificial syrups, notice how natural notes open up as the cup turns warm.',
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
