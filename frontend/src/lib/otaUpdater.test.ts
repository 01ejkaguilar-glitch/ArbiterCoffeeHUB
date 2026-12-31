import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  meetsMinNativeVersion,
  parseSemverParts,
  shouldApplyOtaManifest,
} from '@/lib/otaUpdater';

describe('otaUpdater helpers', () => {
  it('parses semver strings safely including prefixes and build metadata', () => {
    expect(parseSemverParts('1.2.3')).toEqual([1, 2, 3]);
    expect(parseSemverParts('v2.10.4-abc1234')).toEqual([2, 10, 4]);
    expect(parseSemverParts('1.0')).toEqual([1, 0, 0]);
    expect(parseSemverParts('builtin')).toEqual([0, 0, 0]);
  });

  it('compares semver versions accurately', () => {
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.1', '1.0.0')).toBe(1);
    expect(compareSemver('1.2.0', '1.10.0')).toBe(-1);
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1);
  });

  it('checks minimum native version compatibility', () => {
    expect(meetsMinNativeVersion('1.0.0', undefined)).toBe(true);
    expect(meetsMinNativeVersion('1.2.0', '1.0.0')).toBe(true);
    expect(meetsMinNativeVersion('1.0.0', '1.0.0')).toBe(true);
    expect(meetsMinNativeVersion('1.0.0', '1.1.0')).toBe(false);
    expect(meetsMinNativeVersion(undefined, '1.0.0')).toBe(true);
  });

  it('decides when to apply an OTA manifest', () => {
    const valid = {
      version: '1.0.42-abc1234',
      url: 'https://arbitercoffeeshop.com/ota/bundles/1.0.42-abc1234.zip',
      minNativeVersion: '1.0.0',
    };

    expect(
      shouldApplyOtaManifest(valid, { currentBundleVersion: 'builtin', nativeVersion: '1.0.0' }),
    ).toBe(true);

    expect(
      shouldApplyOtaManifest(valid, {
        currentBundleVersion: '1.0.42-abc1234',
        nativeVersion: '1.0.0',
      }),
    ).toBe(false);

    expect(
      shouldApplyOtaManifest(
        { ...valid, url: 'http://arbitercoffeeshop.com/ota/bundles/1.0.42.zip' },
        { currentBundleVersion: 'builtin', nativeVersion: '1.0.0' },
      ),
    ).toBe(false);

    expect(
      shouldApplyOtaManifest(
        { ...valid, minNativeVersion: '2.0.0' },
        { currentBundleVersion: 'builtin', nativeVersion: '1.2.0' },
      ),
    ).toBe(false);
  });
});
