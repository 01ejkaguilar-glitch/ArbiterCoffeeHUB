import { describe, expect, it } from 'vitest';
import type { CoffeeBean } from '@/types/api';
import {
  ALL_FLAVOR_FAMILIES,
  SPECIALTY_FAMILIES,
  analyzeBeanFlavors,
  beanMatchesFlavorSelection,
  countBeansByFlavor,
  getContrastTextColor,
  getDescriptorColor,
  hasConfiguredTasteProfile,
  hasNoteInString,
  scoreBeanAgainstTastePreferences,
  scoreProductAgainstTastePreferences,
  splitTastingNotes,
  toggleNoteInString,
} from './flavorWheel';

const makeBean = (overrides: Partial<CoffeeBean>): CoffeeBean => ({
  id: 1,
  name: 'Test Bean',
  origin_country: 'Asia',
  tasting_notes: '',
  ...overrides,
});

describe('flavorWheel taxonomy & matching', () => {
  it('contains all 9 families, 28 subfamilies, and 85 leaf descriptors with exact hex colors', () => {
    expect(SPECIALTY_FAMILIES).toHaveLength(6);
    expect(ALL_FLAVOR_FAMILIES).toHaveLength(9);

    const subCount = ALL_FLAVOR_FAMILIES.reduce((sum, f) => sum + f.subfamilies.length, 0);
    const leafCount = ALL_FLAVOR_FAMILIES.reduce(
      (sum, f) => sum + f.subfamilies.reduce((s, sub) => s + sub.descriptors.length, 0),
      0,
    );

    expect(subCount).toBe(28);
    expect(leafCount).toBe(85);
    expect(getDescriptorColor('Lemon')).toBe('#FDE404');
    expect(getDescriptorColor('Dark Chocolate')).toBe('#470604');
    expect(getDescriptorColor('Blueberry')).toBe('#6569B0');
    expect(getDescriptorColor('Rubber')).toBe('#120C0C');
  });

  it('picks readable text contrast on bright vs dark color wheel wedges', () => {
    expect(getContrastTextColor('#FDE404')).toBe('#111815'); // Lemon
    expect(getContrastTextColor('#F7F1BD')).toBe('#111815'); // Jasmine
    expect(getContrastTextColor('#EAB400')).toBe('#111815'); // Sour/Fermented
    expect(getContrastTextColor('#E6E2CE')).toBe('#111815'); // Papery
    expect(getContrastTextColor('#DA1D23')).toBe('#ffffff'); // Fruity
    expect(getContrastTextColor('#470604')).toBe('#ffffff'); // Dark Chocolate
    expect(getContrastTextColor('#120C0C')).toBe('#ffffff'); // Rubber
  });

  it('splits tasting note strings cleanly across commas, semicolons, bullets, and trailing periods', () => {
    expect(splitTastingNotes('Cocoa, Vanilla, Sweet Pineapple, Brown Sugar, Berries.')).toEqual([
      'Cocoa',
      'Vanilla',
      'Sweet Pineapple',
      'Brown Sugar',
      'Berries',
    ]);
    expect(splitTastingNotes('Floral; citrus • bergamot.')).toEqual(['Floral', 'citrus', 'bergamot']);
    expect(splitTastingNotes(null)).toEqual([]);
  });

  it('analyzes real Arbiter bean note strings into core families and subfamilies', () => {
    const png = analyzeBeanFlavors('Cocoa, Vanilla, Sweet Pineapple, Brown Sugar, Berries.');
    expect(png.familyIds.has('nutty-cocoa')).toBe(true);
    expect(png.familyIds.has('sweet')).toBe(true);
    expect(png.familyIds.has('fruity')).toBe(true);
    expect(png.subfamilyIds.has('cocoa')).toBe(true);
    expect(png.subfamilyIds.has('berry')).toBe(true);
    expect(png.hasExtendedFamily).toBe(false);

    const tanzania = analyzeBeanFlavors('Black Tea, Semi-sweet, Chocolate, Lemony, Kiwi, Blackberry.');
    expect(tanzania.familyIds.has('floral')).toBe(true);
    expect(tanzania.familyIds.has('sweet')).toBe(true);
    expect(tanzania.familyIds.has('nutty-cocoa')).toBe(true);
    expect(tanzania.familyIds.has('fruity')).toBe(true);
    expect(tanzania.subfamilyIds.has('black-tea')).toBe(true);
    expect(tanzania.subfamilyIds.has('citrus-fruit')).toBe(true);

    const kenya = analyzeBeanFlavors('Blackcurrant, wine-like, bright acidity, complex');
    expect(kenya.hasExtendedFamily).toBe(true);
    expect(kenya.familyIds.has('sour-fermented')).toBe(true);

    const brazil = analyzeBeanFlavors('Malty Chocolate, Nutty, Sweet Cocoa, Cereal.');
    expect(brazil.familyIds.has('roasted')).toBe(true);
    expect(brazil.subfamilyIds.has('cereal')).toBe(true);
    expect(brazil.familyIds.has('nutty-cocoa')).toBe(true);

    const qc = analyzeBeanFlavors('Butyric acid, Dark Green, Meaty Brothy, Skunky, Petroleum');
    expect(qc.familyIds.has('sour-fermented')).toBe(true);
    expect(qc.familyIds.has('green-vegetative')).toBe(true);
    expect(qc.familyIds.has('other')).toBe(true);
  });

  it('matches beans by family, subfamily, and specific descriptor', () => {
    const png = makeBean({
      name: 'Papua New Guinea',
      tasting_notes: 'Cocoa, Vanilla, Sweet Pineapple, Brown Sugar, Berries.',
    });
    const guatemala = makeBean({
      id: 2,
      name: 'Guatemalan Antigua',
      tasting_notes: 'Cocoa, spice, smoky, full body',
    });

    expect(beanMatchesFlavorSelection(png, null)).toBe(true);
    expect(beanMatchesFlavorSelection(png, { familyId: 'fruity' })).toBe(true);
    expect(beanMatchesFlavorSelection(guatemala, { familyId: 'fruity' })).toBe(false);
    expect(beanMatchesFlavorSelection(png, { familyId: 'fruity', subfamilyId: 'berry' })).toBe(true);
    expect(
      beanMatchesFlavorSelection(png, {
        familyId: 'fruity',
        subfamilyId: 'other-fruit',
        descriptor: 'Pineapple',
      }),
    ).toBe(true);
    expect(beanMatchesFlavorSelection(guatemala, { familyId: 'spices', subfamilyId: 'brown-spice' })).toBe(true);
  });

  it('counts beans per family and subfamily accurately', () => {
    const counts = countBeansByFlavor([
      makeBean({ id: 1, tasting_notes: 'Chocolate, Hazelnut' }),
      makeBean({ id: 2, tasting_notes: 'Black Tea, Jasmine, Lemon' }),
      makeBean({ id: 3, tasting_notes: 'Dark Chocolate, Blackberry' }),
    ]);

    expect(counts.byFamily['nutty-cocoa']).toBe(2);
    expect(counts.byFamily.floral).toBe(1);
    expect(counts.byFamily.fruity).toBe(2);
    expect(counts.bySubfamily.cocoa).toBe(2);
    expect(counts.bySubfamily.nutty).toBe(1);
  });

  it('toggles standardized notes without wiping custom entries', () => {
    const start = 'House Blend, Cocoa, Lemony.';
    expect(hasNoteInString(start, 'cocoa')).toBe(true);
    expect(toggleNoteInString(start, 'Vanilla')).toBe('House Blend, Cocoa, Lemony, Vanilla');
    expect(toggleNoteInString(start, 'cocoa')).toBe('House Blend, Lemony');
  });

  it('scores beans against customer taste preferences', () => {
    const tanzania = makeBean({
      id: 1,
      name: 'Tanzania',
      processing_method: 'Washed',
      tasting_notes: 'Black Tea, Semi-sweet, Chocolate, Lemony, Kiwi, Blackberry.',
    });
    const res = scoreBeanAgainstTastePreferences(tanzania, {
      flavor_families: ['floral', 'nutty-cocoa'],
      flavor_notes: ['Black Tea'],
      favorite_roast: 'washed',
    });

    expect(res.score).toBeGreaterThan(50);
    expect(res.matchPercent).toBeGreaterThanOrEqual(45);
    expect(res.matchPercent).toBeLessThanOrEqual(99);
    expect(res.matchedLabels).toContain('Floral');
    expect(res.matchedLabels).toContain('Black Tea');
    expect(res.matchedLabels).toContain('Washed Process');
  });

  it('scores acidity level and detects configured specialty taste profiles', () => {
    expect(hasConfiguredTasteProfile(null)).toBe(false);
    expect(hasConfiguredTasteProfile({ flavor_families: [], brew_style: 'any' })).toBe(false);
    expect(hasConfiguredTasteProfile({ brew_style: 'pour_over' })).toBe(true);

    const ethiopia = makeBean({
      id: 2,
      name: 'Ethiopia Guji',
      processing_method: 'Washed',
      elevation: '1950 M',
      tasting_notes: 'Jasmine, Lemon, Black Tea',
    });
    const scored = scoreBeanAgainstTastePreferences(ethiopia, {
      flavor_families: ['floral'],
      acidity_level: 'bright',
    });
    expect(scored.score).toBe(30);
    expect(scored.matchedLabels).toContain('Bright & Lively');
  });

  it('scores menu products against specialty brew style, temp, and milk prefs', () => {
    const icedOatLatte = {
      name: 'Iced Oat Latte',
      description: 'Double espresso over ice with silky oat milk and cocoa finish.',
      category: { id: 1, name: 'Signature Beverages' },
    };
    const res = scoreProductAgainstTastePreferences(icedOatLatte, {
      brew_style: 'milk_craft',
      serving_temp: 'iced',
      milk_preference: 'oat',
      flavor_families: ['nutty-cocoa'],
    });
    expect(res.score).toBeGreaterThan(40);
    expect(res.matchedLabels).toContain('Milk-Craft');
    expect(res.matchedLabels).toContain('Iced');
  });
});
