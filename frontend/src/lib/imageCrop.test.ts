import { describe, expect, it } from 'vitest';
import {
  CROP_ASPECT_PRESETS,
  clampPanOffset,
  computeBaseCoverSize,
  formatFileSizeKb,
} from './imageCrop';

describe('imageCrop geometry helpers', () => {
  it('defines 4:3 menu card (1200x900) and 1:1 square (1000x1000) presets', () => {
    expect(CROP_ASPECT_PRESETS['4:3'].outputWidth).toBe(1200);
    expect(CROP_ASPECT_PRESETS['4:3'].outputHeight).toBe(900);
    expect(CROP_ASPECT_PRESETS['1:1'].outputWidth).toBe(1000);
    expect(CROP_ASPECT_PRESETS['1:1'].outputHeight).toBe(1000);
  });

  it('computes cover sizes that always fill the frame for landscape, portrait, square, and rotated photos', () => {
    const landscape = computeBaseCoverSize(2000, 1000, 400, 300, 0);
    expect(landscape.displayWidth).toBeGreaterThanOrEqual(400);
    expect(landscape.displayHeight).toBeCloseTo(300);

    const portrait = computeBaseCoverSize(1000, 2000, 400, 300, 0);
    expect(portrait.displayWidth).toBeCloseTo(400);
    expect(portrait.displayHeight).toBeGreaterThanOrEqual(300);

    const square = computeBaseCoverSize(1000, 1000, 400, 300, 0);
    expect(square.displayWidth).toBeCloseTo(400);
    expect(square.displayHeight).toBeCloseTo(400);

    const rotated = computeBaseCoverSize(1000, 2000, 400, 300, 90);
    expect(rotated.effectiveWidth).toBe(2000);
    expect(rotated.effectiveHeight).toBe(1000);
    expect(rotated.displayWidth).toBeGreaterThanOrEqual(400);
    expect(rotated.displayHeight).toBeCloseTo(300);
  });

  it('clamps pan offsets symmetrically so no blank gaps appear', () => {
    const atOne = clampPanOffset(500, -500, 2000, 1000, 400, 300, 1, 0);
    expect(atOne.maxOffsetY).toBeCloseTo(0);
    expect(atOne.panY).toBe(0);
    expect(atOne.maxOffsetX).toBeCloseTo(100);
    expect(atOne.panX).toBeCloseTo(100);

    const atTwo = clampPanOffset(-999, 999, 1000, 1000, 300, 300, 2, 0);
    expect(atTwo.maxOffsetX).toBeCloseTo(150);
    expect(atTwo.maxOffsetY).toBeCloseTo(150);
    expect(atTwo.panX).toBeCloseTo(-150);
    expect(atTwo.panY).toBeCloseTo(150);
  });

  it('formats file sizes cleanly in KB and MB', () => {
    expect(formatFileSizeKb(0)).toBe('0 KB');
    expect(formatFileSizeKb(420)).toBe('1 KB');
    expect(formatFileSizeKb(164 * 1024)).toBe('164 KB');
    expect(formatFileSizeKb(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });
});
