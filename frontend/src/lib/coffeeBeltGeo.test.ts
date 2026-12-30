import { describe, expect, it } from 'vitest';
import {
  ARBITER_SHOP_COORDS,
  distanceKm,
  elevationToPinHeight,
  latLngToVector3,
  mapBeansToGlobe,
  parseElevationMeters,
  resolveBeanCoordinates,
  resolveRegionFocus,
} from './coffeeBeltGeo';
import type { CoffeeBean } from '@/types/api';

const makeBean = (overrides: Partial<CoffeeBean> & Pick<CoffeeBean, 'id' | 'name' | 'origin_country'>): CoffeeBean => ({
  ...overrides,
});

describe('coffeeBeltGeo', () => {
  it('parses single and ranged elevation strings into midpoint meters', () => {
    expect(parseElevationMeters('1525 M')).toBe(1525);
    expect(parseElevationMeters('1600 - 1800 M')).toBe(1700);
    expect(parseElevationMeters('1,200–1,500 masl')).toBe(1350);
    expect(parseElevationMeters('~1,950m')).toBe(1950);
    expect(parseElevationMeters('High altitude')).toBeNull();
    expect(parseElevationMeters(null)).toBeNull();
  });

  it('scales pin heights monotonically with elevation', () => {
    const low = elevationToPinHeight(700);
    const mid = elevationToPinHeight(1500);
    const high = elevationToPinHeight(2200);
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);
    expect(high).toBeLessThanOrEqual(0.15);
  });

  it('resolves sub-regions, countries, demonyms, and region groups accurately', () => {
    const yirg = resolveBeanCoordinates(
      makeBean({ id: 1, name: 'Ethiopian Yirgacheffe', origin_country: 'East Africa' }),
    );
    expect(yirg.matchedLocation).toBe('Yirgacheffe, Ethiopia');
    expect(yirg.lat).toBeCloseTo(6.16, 1);

    const png = resolveBeanCoordinates(
      makeBean({ id: 2, name: 'Papua New Guinea', origin_country: 'Oceania' }),
    );
    expect(png.matchedLocation).toBe('Papua New Guinea');
    expect(png.lng).toBeCloseTo(145.39, 1);

    const tz = resolveBeanCoordinates(
      makeBean({ id: 3, name: 'Tanzania', origin_country: 'East Africa' }),
    );
    expect(tz.matchedLocation).toBe('Tanzania');
    expect(tz.lat).toBeLessThan(0);

    const ph = resolveBeanCoordinates(
      makeBean({ id: 4, name: 'Sagada Arabica', origin_country: 'Philippines', region: 'Benguet' }),
    );
    expect(ph.matchedLocation).toBe('Benguet, Philippines');

    const fallback = resolveBeanCoordinates(
      makeBean({ id: 5, name: 'House Espresso Reserve', origin_country: 'Central America' }),
    );
    expect(fallback.lat).toBeGreaterThan(10);
    expect(fallback.lng).toBeLessThan(-80);
  });

  it('applies deterministic circular offset when beans share identical coordinates', () => {
    const beans = [
      makeBean({ id: 1, name: 'Colombia A', origin_country: 'Colombia', elevation: '1700 M' }),
      makeBean({ id: 2, name: 'Colombia B', origin_country: 'Colombia', elevation: '1900 M' }),
      makeBean({ id: 3, name: 'Colombia C', origin_country: 'Colombia', elevation: '1500 M' }),
    ];

    const mapped = mapBeansToGlobe(beans, { todayIds: new Set([2]) });
    expect(mapped).toHaveLength(3);
    expect(mapped[0].lat !== mapped[1].lat || mapped[0].lng !== mapped[1].lng).toBe(true);
    expect(mapped[1].lat !== mapped[2].lat || mapped[1].lng !== mapped[2].lng).toBe(true);
    expect(mapped[1].isServingToday).toBe(true);
    expect(mapped[0].isServingToday).toBe(false);
    expect(mapped[1].pinHeight).toBeGreaterThan(mapped[2].pinHeight);
  });

  it('computes accurate Haversine distances and Three.js sphere alignment', () => {
    expect(distanceKm(ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng, ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng)).toBe(0);
    const ethiopiaKm = distanceKm(6.16, 38.2, ARBITER_SHOP_COORDS.lat, ARBITER_SHOP_COORDS.lng);
    expect(ethiopiaKm).toBeGreaterThan(8800);
    expect(ethiopiaKm).toBeLessThan(9600);

    const [x0, y0, z0] = latLngToVector3(0, 0, 1);
    expect(x0).toBeCloseTo(1, 5);
    expect(y0).toBeCloseTo(0, 5);
    expect(z0).toBeCloseTo(0, 5);

    const [x90, y90, z90] = latLngToVector3(0, 90, 1);
    expect(x90).toBeCloseTo(0, 5);
    expect(y90).toBeCloseTo(0, 5);
    expect(z90).toBeCloseTo(-1, 5);

    const [xn, yn, zn] = latLngToVector3(90, 0, 1);
    expect(xn).toBeCloseTo(0, 5);
    expect(yn).toBeCloseTo(1, 5);
    expect(zn).toBeCloseTo(0, 5);
  });

  it('computes circular mean focus for regions', () => {
    const mapped = mapBeansToGlobe([
      makeBean({ id: 1, name: 'Ethiopia', origin_country: 'East Africa' }),
      makeBean({ id: 2, name: 'Kenya', origin_country: 'East Africa' }),
    ]);
    const focus = resolveRegionFocus('East Africa', mapped);
    expect(focus.lng).toBeGreaterThan(30);
    expect(focus.lng).toBeLessThan(45);
  });
});
