import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

export interface OtaManifest {
  version: string;
  url: string;
  sha256?: string;
  minNativeVersion?: string;
  mandatory?: boolean;
  releasedAt?: string;
  notes?: string;
}

export interface OtaUpdateReadyDetail {
  version: string;
  notes?: string;
  mandatory: boolean;
}

export interface OtaBundleInfo {
  nativeVersion: string | null;
  bundleVersion: string;
  isBuiltin: boolean;
  pendingVersion: string | null;
}

export const OTA_READY_EVENT = 'arbiter:ota-ready';
export const DEFAULT_OTA_MANIFEST_URL = 'https://arbitercoffeeshop.com/ota/latest.json';
const CHECK_COOLDOWN_MS = 10 * 60 * 1000;

let lastCheckAt = 0;
let inFlightCheck: Promise<boolean> | null = null;
let pendingBundleId: string | null = null;
let pendingOtaDetail: OtaUpdateReadyDetail | null = null;

export function getPendingOtaUpdate(): OtaUpdateReadyDetail | null {
  return pendingOtaDetail;
}

export async function getOtaBundleInfo(): Promise<OtaBundleInfo> {
  if (!Capacitor.isNativePlatform()) {
    return {
      nativeVersion: null,
      bundleVersion: 'Web PWA',
      isBuiltin: true,
      pendingVersion: null,
    };
  }
  try {
    const info = await CapacitorUpdater.current();
    const version = info?.bundle?.version?.trim() || 'builtin';
    return {
      nativeVersion: info?.native?.trim() || null,
      bundleVersion: version,
      isBuiltin: version === 'builtin' || info?.bundle?.id === 'builtin',
      pendingVersion: pendingOtaDetail?.version ?? null,
    };
  } catch {
    return {
      nativeVersion: null,
      bundleVersion: 'builtin',
      isBuiltin: true,
      pendingVersion: pendingOtaDetail?.version ?? null,
    };
  }
}

/** Parses the leading X.Y.Z semver tuple, ignoring any leading `v` or prerelease/build suffix. */
export function parseSemverParts(v: string): [number, number, number] {
  const cleaned = v.trim().replace(/^v/i, '').split(/[-+]/)[0] ?? '';
  const nums = cleaned.split('.').map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

/** Compares two semver strings (`-1`, `0`, or `1`). */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] < pb[i]) return -1;
    if (pa[i] > pb[i]) return 1;
  }
  return 0;
}

/** Returns true when `currentNative` meets `minNative` (or when `minNative` is not specified). */
export function meetsMinNativeVersion(
  currentNative: string | undefined,
  minNative?: string,
): boolean {
  if (!minNative || !minNative.trim()) return true;
  if (!currentNative || !currentNative.trim()) return true;
  return compareSemver(currentNative, minNative) >= 0;
}

/** Pure predicate validating whether a fetched OTA manifest should be downloaded and applied. */
export function shouldApplyOtaManifest(
  manifest: OtaManifest | null | undefined,
  state: { currentBundleVersion: string; nativeVersion?: string },
): boolean {
  if (!manifest || typeof manifest !== 'object') return false;
  const version = typeof manifest.version === 'string' ? manifest.version.trim() : '';
  const url = typeof manifest.url === 'string' ? manifest.url.trim() : '';
  if (!version || !url.startsWith('https://')) return false;
  if (version === state.currentBundleVersion) return false;
  return meetsMinNativeVersion(state.nativeVersion, manifest.minNativeVersion);
}

function getManifestUrl(): string {
  const envUrl = import.meta.env.VITE_OTA_MANIFEST_URL as string | undefined;
  return (envUrl && envUrl.trim()) || DEFAULT_OTA_MANIFEST_URL;
}

/** Marks the currently running native bundle healthy so the rollback watchdog will not revert it. */
export async function notifyNativeAppReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // Never crash startup if updater plugin is unavailable
  }
}

/**
 * Checks the self-hosted OTA manifest for a newer web bundle and downloads it in the background.
 * Returns true if a new bundle was downloaded and queued (or immediately applied if mandatory).
 */
export async function checkForOtaUpdate(options?: { force?: boolean }): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;

  const now = Date.now();
  if (!options?.force && lastCheckAt > 0 && now - lastCheckAt < CHECK_COOLDOWN_MS) {
    return false;
  }

  if (inFlightCheck) return inFlightCheck;

  inFlightCheck = (async (): Promise<boolean> => {
    lastCheckAt = Date.now();
    try {
      const currentInfo = await CapacitorUpdater.current();
      const currentBundleVersion =
        currentInfo?.bundle?.version ||
        (import.meta.env.VITE_APP_BUNDLE_VERSION as string | undefined) ||
        'builtin';
      const nativeVersion = currentInfo?.native;

      const manifestUrl = getManifestUrl();
      const separator = manifestUrl.includes('?') ? '&' : '?';
      const response = await fetch(`${manifestUrl}${separator}t=${Date.now()}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) return false;
      const manifest = (await response.json()) as OtaManifest;

      if (!shouldApplyOtaManifest(manifest, { currentBundleVersion, nativeVersion })) {
        return false;
      }

      const downloaded = await CapacitorUpdater.download({
        url: manifest.url,
        version: manifest.version,
        ...(manifest.sha256 ? { checksum: manifest.sha256 } : {}),
      });

      if (manifest.mandatory) {
        await CapacitorUpdater.set(downloaded);
        return true;
      }

      pendingBundleId = downloaded.id;
      pendingOtaDetail = {
        version: manifest.version,
        notes: manifest.notes,
        mandatory: false,
      };
      await CapacitorUpdater.next(downloaded);
      window.dispatchEvent(
        new CustomEvent<OtaUpdateReadyDetail>(OTA_READY_EVENT, {
          detail: pendingOtaDetail,
        }),
      );
      return true;
    } catch {
      // Silently ignore offline/network/manifest errors so the app remains usable
      return false;
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

/** Immediately reloads into the downloaded pending OTA bundle. */
export async function applyPendingOtaNow(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (pendingBundleId) {
      await CapacitorUpdater.set({ id: pendingBundleId });
      pendingBundleId = null;
      pendingOtaDetail = null;
      return;
    }
    await CapacitorUpdater.reload();
  } catch {
    window.location.reload();
  }
}
