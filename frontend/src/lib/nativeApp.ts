import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { checkForNativeApkUpdate } from '@/lib/apkUpdater';
import { NATIVE_OAUTH_SCHEME } from '@/lib/googleOAuth';
import { initNativePushListeners } from '@/lib/nativePush';
import { checkForOtaUpdate, notifyNativeAppReady } from '@/lib/otaUpdater';

let nativeShellInitialized = false;

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function nativePlatform(): 'android' | 'ios' | 'web' {
  const platform = Capacitor.getPlatform();
  if (platform === 'android' || platform === 'ios') return platform;
  return 'web';
}

/**
 * Bootstraps native Capacitor integrations (status bar, hardware back button,
 * OTA rollback watchdog acknowledgement, and background OTA update checks).
 * Safe no-op on web browsers.
 */
export function initNativeShell(): void {
  if (!isNativeApp() || nativeShellInitialized) return;
  nativeShellInitialized = true;

  // Acknowledge bundle boot immediately so @capgo/capacitor-updater keeps it active
  void notifyNativeAppReady();

  // Register native push notification channels and tap deep-link listeners
  initNativePushListeners();

  // Match Arbiter Coffee emerald brand chrome on native status bars
  void (async () => {
    try {
      await StatusBar.setStyle({ style: Style.Light });
      if (nativePlatform() === 'android') {
        await StatusBar.setBackgroundColor({ color: '#006837' });
      }
    } catch {
      // Ignore on unsupported webviews/devices
    }
  })();

  // Android hardware back button navigates SPA history instead of closing abruptly
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void App.minimizeApp();
    }
  });

  // Check for OTA and native APK updates slightly after initial paint and on app resume
  window.setTimeout(() => {
    void checkForOtaUpdate();
    void checkForNativeApkUpdate();
  }, 2500);

  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      void checkForOtaUpdate();
      void checkForNativeApkUpdate();
    }
  });

  // Handle Google & Facebook OAuth return deep links from Chrome Custom Tabs / Safari
  void App.addListener('appUrlOpen', ({ url }) => {
    if (!url) return;
    const googlePrefix = `${NATIVE_OAUTH_SCHEME}://auth/google/callback`;
    const facebookPrefix = `${NATIVE_OAUTH_SCHEME}://auth/facebook/callback`;

    if (url.startsWith(googlePrefix)) {
      void Browser.close().catch(() => {});
      const queryIdx = url.indexOf('?');
      const query = queryIdx >= 0 ? url.slice(queryIdx) : '';
      window.location.assign(`/auth/google/callback${query}`);
      return;
    }

    if (url.startsWith(facebookPrefix)) {
      void Browser.close().catch(() => {});
      const queryIdx = url.indexOf('?');
      const query = queryIdx >= 0 ? url.slice(queryIdx) : '';
      window.location.assign(`/auth/facebook/callback${query}`);
    }
  });
}
