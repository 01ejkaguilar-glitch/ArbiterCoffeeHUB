import { describe, expect, it } from 'vitest';
import type { CoffeeBean } from '@/types/api';
import {
  ALL_FLAVOR_FAMILIES,
  SPECIALTY_FAMILIES,
  analyzeBeanFlavors,
  beanMatchesFlavorSelection,
  countBeansByFlavor,
  hasNoteInString,
  scoreBeanAgainstTastePreferences,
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
  it('separates 6 specialty families from the full 9 sensory families', () => {
    expect(SPECIALTY_FAMILIES).toHaveLength(6);
    expect(ALL_FLAVOR_FAMILIES).toHaveLength(9);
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
    expect(beanMatchesFlavorSelection(png, { familyId: 'fruity', subfamilyId: 'other-fruit', descriptor: 'Pineapple' })).toBe(true);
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
    expect(res.matchedLabels).toContain('Floral');
    expect(res.matchedLabels).toContain('Black Tea');
    expect(res.matchedLabels).toContain('Washed Process');
  });
});
