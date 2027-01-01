import { describe, expect, it } from 'vitest';
import {
  formatApkSizeMb,
  formatInstallStatusMessage,
  isNewerAndroidRelease,
} from '@/lib/apkUpdater';

describe('apkUpdater helpers', () => {
  it('detects newer build numbers and semver versions', () => {
    const manifest = {
      version: '1.0.3',
      buildNumber: 3,
      apkUrl: 'https://arbitercoffeeshop.com/downloads/arbiter-coffee.apk',
    };

    expect(isNewerAndroidRelease(manifest, { version: '1.0.2', build: '2' })).toBe(true);
    // Legacy APK with hardcoded versionName "1.0" and versionCode 1
    expect(isNewerAndroidRelease(manifest, { version: '1.0', build: '1' })).toBe(true);
    // Already up to date
    expect(isNewerAndroidRelease(manifest, { version: '1.0.3', build: '3' })).toBe(false);
    // Installed build is newer
    expect(isNewerAndroidRelease(manifest, { version: '1.0.4', build: '4' })).toBe(false);
  });

  it('rejects untrusted URLs or malformed manifests', () => {
    expect(
      isNewerAndroidRelease(
        {
          version: '1.0.9',
          buildNumber: 9,
          apkUrl: 'https://evil.example.com/app.apk',
        },
        { version: '1.0.0', build: '1' },
      ),
    ).toBe(false);

    expect(
      isNewerAndroidRelease(
        {
          version: '1.0.9',
          buildNumber: 0,
          apkUrl: 'https://arbitercoffeeshop.com/downloads/arbiter-coffee.apk',
        },
        { version: '1.0.0', build: '1' },
      ),
    ).toBe(false);

    expect(isNewerAndroidRelease(null, { version: '1.0.0', build: '1' })).toBe(false);
  });

  it('formats APK size in megabytes', () => {
    expect(formatApkSizeMb(7917054)).toBe('7.6 MB');
    expect(formatApkSizeMb(0)).toBeNull();
    expect(formatApkSizeMb(undefined)).toBeNull();
  });

  it('formats PackageInstaller.Session status events', () => {
    expect(formatInstallStatusMessage({ status: 'preparing_session' })).toEqual({
      tone: 'info',
      text: 'Preparing Android update…',
    });
    expect(formatInstallStatusMessage({ status: 'pending_user_action' })).toEqual({
      tone: 'info',
      text: 'Tap Update on the Android prompt to finish.',
    });
    expect(formatInstallStatusMessage({ status: 'success' }).tone).toBe('success');
    expect(formatInstallStatusMessage({ status: 'aborted' })).toEqual({
      tone: 'info',
      text: 'Update cancelled.',
    });
    expect(formatInstallStatusMessage({ status: 'failed', message: 'Disk full' })).toEqual({
      tone: 'error',
      text: 'Disk full',
    });
  });
});
