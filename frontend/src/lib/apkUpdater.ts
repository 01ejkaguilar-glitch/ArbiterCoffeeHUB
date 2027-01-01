import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { compareSemver } from '@/lib/otaUpdater';

export interface AndroidReleaseManifest {
  version: string;
  buildNumber: number;
  apkUrl: string;
  sha256?: string;
  sizeBytes?: number;
  buildType?: string;
  releasedAt?: string;
}

export interface ApkDownloadProgress {
  receivedBytes: number;
  totalBytes: number;
  percent: number;
}

export type ApkInstallStatus = 'installing' | 'needs_install_permission' | 'opened_browser';

export type ApkSessionStatus =
  | 'preparing_session'
  | 'pending_user_action'
  | 'success'
  | 'aborted'
  | 'failed';

export interface ApkInstallStatusEvent {
  status: ApkSessionStatus;
  message?: string;
}

interface ApkUpdaterPluginInterface {
  canInstallPackages(): Promise<{ granted: boolean }>;
  openInstallPermissionSettings(): Promise<void>;
  downloadAndInstall(options: {
    url: string;
    sha256?: string;
  }): Promise<{ status: 'installing' | 'needs_install_permission' }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (progress: ApkDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'installStatus',
    listenerFunc: (event: ApkInstallStatusEvent) => void,
  ): Promise<PluginListenerHandle>;
}

const ApkUpdater = registerPlugin<ApkUpdaterPluginInterface>('ApkUpdater');

export const APK_UPDATE_AVAILABLE_EVENT = 'arbiter:apk-update-available';
export const DEFAULT_ANDROID_RELEASE_MANIFEST_URL =
  'https://arbitercoffeeshop.com/downloads/android-latest.json';
const CHECK_COOLDOWN_MS = 10 * 60 * 1000;
const ALLOWED_URL_PREFIX = 'https://arbitercoffeeshop.com/';

let lastCheckAt = 0;
let inFlightCheck: Promise<AndroidReleaseManifest | null> | null = null;
let cachedAvailableRelease: AndroidReleaseManifest | null = null;

function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function getManifestUrl(): string {
  const envUrl = import.meta.env.VITE_ANDROID_RELEASE_MANIFEST_URL as string | undefined;
  return (envUrl && envUrl.trim()) || DEFAULT_ANDROID_RELEASE_MANIFEST_URL;
}

/**
 * Determines whether a remote Android release manifest is newer than the installed APK.
 * Also handles legacy builds whose Gradle `versionCode` was 1 and `versionName` was "1.0".
 */
export function isNewerAndroidRelease(
  manifest: AndroidReleaseManifest | null | undefined,
  installed: { version?: string; build?: string },
): boolean {
  if (!manifest || typeof manifest !== 'object') return false;

  const apkUrl = typeof manifest.apkUrl === 'string' ? manifest.apkUrl.trim() : '';
  const remoteVersion = typeof manifest.version === 'string' ? manifest.version.trim() : '';
  const remoteBuild = Number(manifest.buildNumber);

  if (!apkUrl.startsWith(ALLOWED_URL_PREFIX)) return false;
  if (!remoteVersion || !Number.isInteger(remoteBuild) || remoteBuild <= 0) return false;

  const installedBuild = Number.parseInt(String(installed.build ?? '').trim(), 10);
  if (Number.isInteger(installedBuild) && installedBuild > 0 && installedBuild < remoteBuild) {
    return true;
  }

  const installedVersion = typeof installed.version === 'string' ? installed.version.trim() : '';
  if (installedVersion && compareSemver(installedVersion, remoteVersion) < 0) {
    return true;
  }

  return false;
}

export function getAvailableAndroidRelease(): AndroidReleaseManifest | null {
  return cachedAvailableRelease;
}

export function formatApkSizeMb(sizeBytes?: number): string | null {
  if (!sizeBytes || !Number.isFinite(sizeBytes) || sizeBytes <= 0) return null;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Formats a native `PackageInstaller.Session` status event for display inside React. */
export function formatInstallStatusMessage(event: ApkInstallStatusEvent): {
  tone: 'info' | 'success' | 'error';
  text: string;
} {
  switch (event.status) {
    case 'preparing_session':
      return { tone: 'info', text: 'Preparing Android update…' };
    case 'pending_user_action':
      return { tone: 'info', text: 'Tap Update on the Android prompt to finish.' };
    case 'success':
      return { tone: 'success', text: 'Update installed! Reopen the app if it does not restart automatically.' };
    case 'aborted':
      return { tone: 'info', text: event.message?.trim() || 'Update cancelled.' };
    case 'failed':
      return { tone: 'error', text: event.message?.trim() || 'Installation failed. Please try again.' };
  }
}

/** Returns the installed native app version and build number, or null on web. */
export async function getInstalledAppVersion(): Promise<{ version: string; build: string } | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const info = await App.getInfo();
    return {
      version: info.version?.trim() || '1.0.0',
      build: info.build?.trim() || '1',
    };
  } catch {
    return null;
  }
}

/** Subscribes to native `PackageInstaller.Session` status events (safe no-op on web/iOS). */
export function addApkInstallStatusListener(
  callback: (event: ApkInstallStatusEvent) => void,
): () => void {
  if (!isAndroidNative()) return () => {};
  let disposed = false;
  let handle: PluginListenerHandle | null = null;

  void ApkUpdater.addListener('installStatus', (event) => {
    if (!disposed) callback(event);
  })
    .then((h) => {
      if (disposed) {
        void h.remove().catch(() => {});
      } else {
        handle = h;
      }
    })
    .catch(() => {
      // Ignore on older APKs without native ApkUpdaterPlugin
    });

  return () => {
    disposed = true;
    void handle?.remove().catch(() => {});
  };
}

/**
 * Checks `android-latest.json` for a newer native Android APK build.
 * Safe no-op on web and iOS.
 */
export async function checkForNativeApkUpdate(options?: {
  force?: boolean;
}): Promise<AndroidReleaseManifest | null> {
  if (!isAndroidNative()) return null;

  const now = Date.now();
  if (!options?.force && lastCheckAt > 0 && now - lastCheckAt < CHECK_COOLDOWN_MS) {
    return cachedAvailableRelease;
  }

  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async (): Promise<AndroidReleaseManifest | null> => {
    lastCheckAt = Date.now();
    try {
      const appInfo = await App.getInfo();
      const manifestUrl = getManifestUrl();
      const separator = manifestUrl.includes('?') ? '&' : '?';

      const response = await fetch(`${manifestUrl}${separator}t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) return null;
      const manifest = (await response.json()) as AndroidReleaseManifest;

      if (!isNewerAndroidRelease(manifest, { version: appInfo.version, build: appInfo.build })) {
        cachedAvailableRelease = null;
        return null;
      }

      cachedAvailableRelease = manifest;
      window.dispatchEvent(
        new CustomEvent<AndroidReleaseManifest>(APK_UPDATE_AVAILABLE_EVENT, {
          detail: manifest,
        }),
      );
      return manifest;
    } catch {
      return cachedAvailableRelease;
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

function isUnimplementedPluginError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  const message = (err as { message?: unknown }).message;
  return (
    code === 'UNIMPLEMENTED' ||
    (typeof message === 'string' && message.toLowerCase().includes('not implemented'))
  );
}

/**
 * Downloads the verified APK inside the Android app and opens the native installer dialog.
 * If running on an older APK without the native `ApkUpdater` plugin (e.g., v1.0.2 receiving
 * this code via OTA), gracefully opens the direct APK URL in the system browser.
 */
export async function startNativeApkInstall(
  manifest: AndroidReleaseManifest,
  onProgress?: (progress: ApkDownloadProgress) => void,
): Promise<{ status: ApkInstallStatus }> {
  if (!manifest.apkUrl.startsWith(ALLOWED_URL_PREFIX)) {
    throw new Error('Invalid APK update URL.');
  }

  let handle: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      handle = await ApkUpdater.addListener('downloadProgress', onProgress);
    }

    const result = await ApkUpdater.downloadAndInstall({
      url: manifest.apkUrl,
      sha256: manifest.sha256,
    });
    return { status: result.status };
  } catch (err) {
    if (isUnimplementedPluginError(err)) {
      await Browser.open({ url: manifest.apkUrl });
      return { status: 'opened_browser' };
    }
    throw err;
  } finally {
    await handle?.remove().catch(() => {});
  }
}
