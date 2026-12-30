import { describe, expect, it } from 'vitest';
import {
  CROP_ASPECT_PRESETS,
  clampPanOffset,
  computeBaseCoverSize,
  formatFileSizeKb,
  normalizeRotation,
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
    expect(rotated.baseScale).toBeCloseTo(0.3);
  });

  it('normalizes negative and fractional straighten angles', () => {
    expect(normalizeRotation(-12.5)).toBeCloseTo(347.5);
    expect(normalizeRotation(375.5)).toBeCloseTo(15.5);
    expect(normalizeRotation(0)).toBe(0);
  });

  it('scales and clamps arbitrary straighten angles so all 4 frame corners stay inside the photo', () => {
    // Square 1000x1000 in 400x400 frame rotated 45 deg needs sqrt(2) * 0.4 scale
    const sq45 = computeBaseCoverSize(1000, 1000, 400, 400, 45);
    expect(sq45.baseScale).toBeCloseTo(Math.SQRT2 * 0.4);

    // Check corner-containment invariant for tilted angles & aggressive pan attempts
    const cases = [
      { natW: 1600, natH: 1000, frameW: 400, frameH: 300, zoom: 1, rot: 15, panX: 500, panY: -500 },
      { natW: 1600, natH: 1000, frameW: 400, frameH: 300, zoom: 1.8, rot: -22.5, panX: -400, panY: 350 },
      { natW: 1200, natH: 1600, frameW: 400, frameH: 300, zoom: 1.4, rot: 90 + 12.5, panX: 300, panY: 300 },
    ];

    for (const c of cases) {
      const { baseScale } = computeBaseCoverSize(c.natW, c.natH, c.frameW, c.frameH, c.rot);
      const clamped = clampPanOffset(c.panX, c.panY, c.natW, c.natH, c.frameW, c.frameH, c.zoom, c.rot);
      const totalScale = baseScale * c.zoom;
      const halfImgW = (c.natW * totalScale) / 2;
      const halfImgH = (c.natH * totalScale) / 2;
      const rad = (c.rot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const corners: Array<[number, number]> = [
        [-c.frameW / 2, -c.frameH / 2],
        [c.frameW / 2, -c.frameH / 2],
        [c.frameW / 2, c.frameH / 2],
        [-c.frameW / 2, c.frameH / 2],
      ];

      for (const [fx, fy] of corners) {
        // Inverse of Canvas transform: translate(pan) -> rotate(rot)
        const dx = fx - clamped.panX;
        const dy = fy - clamped.panY;
        const imgX = dx * cos + dy * sin;
        const imgY = -dx * sin + dy * cos;
        expect(Math.abs(imgX)).toBeLessThanOrEqual(halfImgW + 1e-6);
        expect(Math.abs(imgY)).toBeLessThanOrEqual(halfImgH + 1e-6);
      }
    }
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
