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
