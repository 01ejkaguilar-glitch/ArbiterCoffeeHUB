import { describe, expect, it } from 'vitest';
import {
  ARBITER_SHOP_COORDS,
  DEFAULT_CLOCK_IN_RADIUS_METERS,
  formatDistance,
  haversineDistanceMeters,
} from './geofence';

describe('geofence helpers', () => {
  it('returns 0 m at Arbiter Coffee Shop coordinates', () => {
    const dist = haversineDistanceMeters(
      ARBITER_SHOP_COORDS.latitude,
      ARBITER_SHOP_COORDS.longitude,
      ARBITER_SHOP_COORDS.latitude,
      ARBITER_SHOP_COORDS.longitude,
    );
    expect(dist).toBe(0);
  });

  it('classifies ~602 m inside the 1 km radius and ~1.49 km outside', () => {
    const inside = haversineDistanceMeters(
      12.7570,
      121.4826,
      ARBITER_SHOP_COORDS.latitude,
      ARBITER_SHOP_COORDS.longitude,
    );
    const outside = haversineDistanceMeters(
      12.7650,
      121.4826,
      ARBITER_SHOP_COORDS.latitude,
      ARBITER_SHOP_COORDS.longitude,
    );

    expect(inside).toBeGreaterThan(550);
    expect(inside).toBeLessThan(DEFAULT_CLOCK_IN_RADIUS_METERS);
    expect(outside).toBeGreaterThan(1400);
    expect(outside).toBeGreaterThan(DEFAULT_CLOCK_IN_RADIUS_METERS);
  });

  it('formats meters and kilometers clearly', () => {
    expect(formatDistance(0)).toBe('0 m');
    expect(formatDistance(245.4)).toBe('245 m');
    expect(formatDistance(1000)).toBe('1 km');
    expect(formatDistance(1491)).toBe('1.49 km');
  });
});
