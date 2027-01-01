import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, RefreshCw, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  APK_UPDATE_AVAILABLE_EVENT,
  addApkInstallStatusListener,
  checkForNativeApkUpdate,
  formatApkSizeMb,
  formatInstallStatusMessage,
  getAvailableAndroidRelease,
  getInstalledAppVersion,
  startNativeApkInstall,
  type AndroidReleaseManifest,
  type ApkDownloadProgress,
} from '@/lib/apkUpdater';
import { isNativeApp, nativePlatform } from '@/lib/nativeApp';
import {
  OTA_READY_EVENT,
  applyPendingOtaNow,
  checkForOtaUpdate,
  getOtaBundleInfo,
  getPendingOtaUpdate,
  type OtaBundleInfo,
  type OtaUpdateReadyDetail,
} from '@/lib/otaUpdater';
import { cn } from '@/lib/utils';

export function AppUpdatesCard({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const native = isNativeApp();
  const isAndroid = nativePlatform() === 'android';
  const isDark = variant === 'dark';

  const [installedVersion, setInstalledVersion] = useState<{ version: string; build: string } | null>(null);
  const [bundleInfo, setBundleInfo] = useState<OtaBundleInfo | null>(null);
  const [apkUpdate, setApkUpdate] = useState<AndroidReleaseManifest | null>(() =>
    getAvailableAndroidRelease(),
  );
  const [otaUpdate, setOtaUpdate] = useState<OtaUpdateReadyDetail | null>(() =>
    getPendingOtaUpdate(),
  );
  const [checking, setChecking] = useState(false);
  const [installingApk, setInstallingApk] = useState(false);
  const [apkProgress, setApkProgress] = useState<ApkDownloadProgress | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);

  const loadVersions = useCallback(async () => {
    const [appVer, ota] = await Promise.all([
      getInstalledAppVersion(),
      getOtaBundleInfo(),
    ]);
    setInstalledVersion(appVer);
    setBundleInfo(ota);
    setOtaUpdate(getPendingOtaUpdate());
    setApkUpdate(getAvailableAndroidRelease());
  }, []);

  useEffect(() => {
    void loadVersions();

    if (!native) return;

    const onOtaReady = (event: Event) => {
      const detail = (event as CustomEvent<OtaUpdateReadyDetail>).detail;
      if (detail?.version) {
        setOtaUpdate(detail);
        setStatusMessage({
          tone: 'success',
          text: `Live update ${detail.version} is ready — restart to apply.`,
        });
      }
    };
    const onApkAvailable = (event: Event) => {
      const detail = (event as CustomEvent<AndroidReleaseManifest>).detail;
      if (detail?.version && detail?.apkUrl) {
        setApkUpdate(detail);
      }
    };

    const removeSessionListener = addApkInstallStatusListener((event) => {
      setStatusMessage(formatInstallStatusMessage(event));
      if (event.status === 'aborted' || event.status === 'failed' || event.status === 'success') {
        setInstallingApk(false);
        setApkProgress(null);
      }
    });

    window.addEventListener(OTA_READY_EVENT, onOtaReady);
    window.addEventListener(APK_UPDATE_AVAILABLE_EVENT, onApkAvailable);
    return () => {
      removeSessionListener();
      window.removeEventListener(OTA_READY_EVENT, onOtaReady);
      window.removeEventListener(APK_UPDATE_AVAILABLE_EVENT, onApkAvailable);
    };
  }, [native, loadVersions]);

  const handleCheckForUpdates = async () => {
    setChecking(true);
    setStatusMessage(null);
    try {
      if (!native) {
        const reg =
          typeof navigator !== 'undefined' && 'serviceWorker' in navigator
            ? await navigator.serviceWorker.getRegistration()
            : undefined;
        await reg?.update();
        setStatusMessage({
          tone: 'success',
          text: reg?.waiting
            ? 'A new web version is ready — refresh the page to apply.'
            : 'You are on the latest web version.',
        });
        return;
      }

      const [nextApk, gotOta] = await Promise.all([
        isAndroid ? checkForNativeApkUpdate({ force: true }) : Promise.resolve(null),
        checkForOtaUpdate({ force: true }),
      ]);
      await loadVersions();

      if (nextApk) {
        setApkUpdate(nextApk);
        setStatusMessage({
          tone: 'info',
          text: `New app version v${nextApk.version} is available.`,
        });
      } else if (gotOta || getPendingOtaUpdate()) {
        const pending = getPendingOtaUpdate();
        setOtaUpdate(pending);
        setStatusMessage({
          tone: 'success',
          text: `Update ${pending?.version ?? ''} downloaded — restart to apply.`.trim(),
        });
      } else {
        setStatusMessage({
          tone: 'success',
          text: "You're up to date.",
        });
      }
    } catch (err) {
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not check for updates.',
      });
    } finally {
      setChecking(false);
    }
  };

  const handleInstallApk = async () => {
    if (!apkUpdate) return;
    setInstallingApk(true);
    setApkProgress({ receivedBytes: 0, totalBytes: apkUpdate.sizeBytes ?? 0, percent: 0 });
    setStatusMessage({ tone: 'info', text: 'Downloading & verifying APK…' });
    try {
      const result = await startNativeApkInstall(apkUpdate, (progress) => {
        setApkProgress(progress);
      });
      if (result.status === 'needs_install_permission') {
        setInstallingApk(false);
        setApkProgress(null);
        setStatusMessage({
          tone: 'info',
          text: "Enable 'Allow from this source' for Arbiter Coffee Shop, then tap Update now again.",
        });
      } else if (result.status === 'opened_browser') {
        setInstallingApk(false);
        setApkProgress(null);
        setStatusMessage({
          tone: 'info',
          text: 'Opened download in browser — tap the downloaded APK to install.',
        });
      } else {
        setStatusMessage({
          tone: 'info',
          text: 'Tap Update on the Android prompt to finish.',
        });
      }
    } catch (err) {
      setInstallingApk(false);
      setApkProgress(null);
      setStatusMessage({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not download update.',
      });
    }
  };

  const appVersionLabel = installedVersion
    ? `v${installedVersion.version} (build ${installedVersion.build})`
    : native
      ? 'Loading…'
      : 'Web App (PWA)';

  const otaVersionLabel = bundleInfo
    ? bundleInfo.isBuiltin && native
      ? 'Built-in'
      : bundleInfo.bundleVersion
    : '—';

  return (
    <div
      className={cn(
        'rounded-3xl border p-5 sm:p-6',
        isDark
          ? 'border-white/10 bg-white/5 text-white'
          : 'border-ink-100 bg-white text-brand-black shadow-soft',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-xl',
              isDark ? 'bg-brand-green/20 text-brand-green' : 'bg-leaf-50 text-brand-green-dark',
            )}
          >
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div>
            <h3 className="font-display text-lg font-bold">App Updates</h3>
            <p className={cn('text-sm', isDark ? 'text-white/65' : 'text-ink-500')}>
              {native
                ? 'Live menu & UI updates install automatically in the background.'
                : 'Install the Android app for faster access and in-app updates.'}
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 font-medium',
                  isDark ? 'bg-white/10 text-white/85' : 'bg-ink-50 text-ink-700',
                )}
              >
                App: <span className="font-mono font-semibold">{appVersionLabel}</span>
              </span>
              {native && (
                <span
                  className={cn(
                    'rounded-full px-2.5 py-1 font-medium',
                    isDark ? 'bg-white/10 text-white/85' : 'bg-ink-50 text-ink-700',
                  )}
                >
                  Bundle: <span className="font-mono font-semibold">{otaVersionLabel}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!native && (
            <Link
              to="/app"
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors',
                isDark
                  ? 'border-white/15 text-white/85 hover:bg-white/10'
                  : 'border-ink-200 text-ink-700 hover:bg-ink-50',
              )}
            >
              <Download className="size-3.5" aria-hidden />
              Get Android App
            </Link>
          )}
          <Button
            size="sm"
            variant={isDark ? 'outline' : 'secondary'}
            loading={checking}
            disabled={installingApk}
            onClick={() => void handleCheckForUpdates()}
          >
            <RefreshCw className="size-4" aria-hidden />
            Check for Updates
          </Button>
        </div>
      </div>

      {native && apkUpdate && (
        <div
          className={cn(
            'mt-4 rounded-2xl border p-4',
            isDark
              ? 'border-brand-green/35 bg-brand-green/10'
              : 'border-brand-green/25 bg-leaf-50/70',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                New APK available: v{apkUpdate.version}
                {formatApkSizeMb(apkUpdate.sizeBytes) ? ` · ${formatApkSizeMb(apkUpdate.sizeBytes)}` : ''}
              </p>
              <p className={cn('text-xs', isDark ? 'text-white/70' : 'text-ink-600')}>
                {installingApk && apkProgress && apkProgress.percent > 0
                  ? `Downloading… ${apkProgress.percent}%`
                  : 'Downloads and installs directly inside the app with SHA-256 verification.'}
              </p>
            </div>
            <Button size="sm" loading={installingApk} onClick={() => void handleInstallApk()}>
              <Download className="size-4" aria-hidden />
              {installingApk ? 'Updating…' : 'Update now'}
            </Button>
          </div>
          {installingApk && (
            <div
              className={cn(
                'mt-3 h-1.5 w-full overflow-hidden rounded-full',
                isDark ? 'bg-white/15' : 'bg-brand-green/15',
              )}
            >
              <div
                className="h-full rounded-full bg-brand-green transition-all duration-150"
                style={{ width: `${Math.max(4, apkProgress?.percent ?? 0)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {native && !apkUpdate && otaUpdate && (
        <div
          className={cn(
            'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4',
            isDark
              ? 'border-brand-green/35 bg-brand-green/10'
              : 'border-brand-green/25 bg-leaf-50/70',
          )}
        >
          <p className="text-sm font-medium">
            Update <span className="font-mono font-semibold">{otaUpdate.version}</span> ready to apply.
          </p>
          <Button size="sm" onClick={() => void applyPendingOtaNow()}>
            Restart now
          </Button>
        </div>
      )}

      {statusMessage && (
        <p
          role={statusMessage.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'mt-3 flex items-center gap-1.5 text-xs font-medium',
            statusMessage.tone === 'error'
              ? isDark
                ? 'text-red-300'
                : 'text-red-600'
              : isDark
                ? 'text-brand-green'
                : 'text-brand-green-dark',
          )}
        >
          {statusMessage.tone !== 'error' && <CheckCircle2 className="size-4 shrink-0" aria-hidden />}
          <span>{statusMessage.text}</span>
        </p>
      )}
    </div>
  );
}
