import { useEffect, useState } from 'react';
import { BellRing, Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/context/AuthContext';
import { MANAGER_ROLES, STAFF_ROLES, SUPER_ADMIN_ROLES, hasAnyRole } from '@/lib/auth';
import { isNativeApp } from '@/lib/nativeApp';
import { OTA_READY_EVENT, applyPendingOtaNow, type OtaUpdateReadyDetail } from '@/lib/otaUpdater';
import { usePwaInstall } from '@/lib/pwaInstall';
import {
  fetchPushStatus,
  isPushOptedOut,
  isPushSupported,
  subscribeToWebPush,
  syncGrantedPushSubscription,
} from '@/lib/webPush';
import { playChime } from '@/lib/utils';

const PUSH_PROMPT_DISMISS_KEY = 'arbiter.push-prompt-dismissed';
const PUSH_PROMPT_COOLDOWN_MS = 7 * 864e5; // 7 days

function wasPushPromptDismissedRecently(): boolean {
  try {
    const at = Number(window.localStorage.getItem(PUSH_PROMPT_DISMISS_KEY) ?? 0);
    return at > 0 && Date.now() - at < PUSH_PROMPT_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

const toast =
  'fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-2xl p-4 shadow-lift lg:bottom-6 lg:left-auto lg:right-6 lg:mx-0';

export function PwaPrompts() {
  const online = useOnline();
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const { showPrompt, ios, install, dismiss } = usePwaInstall();

  const native = isNativeApp();
  const [showPushCard, setShowPushCard] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const [otaUpdate, setOtaUpdate] = useState<OtaUpdateReadyDetail | null>(null);

  const isStaffOrAdmin =
    hasAnyRole(user, STAFF_ROLES) ||
    hasAnyRole(user, MANAGER_ROLES) ||
    hasAnyRole(user, SUPER_ADMIN_ROLES);

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (native) return;
      // Check for a new version every hour while the app is open
      if (registration) setInterval(() => registration.update(), 60 * 60 * 1000);
    },
  });

  // Listen for downloaded self-hosted OTA updates inside Capacitor native apps.
  useEffect(() => {
    if (!native) return;
    const onOtaReady = (event: Event) => {
      const detail = (event as CustomEvent<OtaUpdateReadyDetail>).detail;
      if (detail?.version) setOtaUpdate(detail);
    };
    window.addEventListener(OTA_READY_EVENT, onOtaReady);
    return () => window.removeEventListener(OTA_READY_EVENT, onOtaReady);
  }, [native]);

  // Automatically sync granted push subscriptions on login, or offer a 1-tap opt-in card.
  useEffect(() => {
    if (native || !isAuthenticated || !user?.id || !isPushSupported()) {
      setShowPushCard(false);
      return;
    }

    let active = true;

    if (Notification.permission === 'granted') {
      setShowPushCard(false);
      if (!isPushOptedOut()) {
        void syncGrantedPushSubscription();
      }
      return;
    }

    if (Notification.permission !== 'default' || isPushOptedOut() || wasPushPromptDismissedRecently()) {
      setShowPushCard(false);
      return;
    }

    void fetchPushStatus()
      .then((status) => {
        if (!active) return;
        if (status.vapid_configured) {
          setPushError(null);
          setShowPushCard(true);
        }
      })
      .catch(() => {
        // Ignore offline/initial check failures
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id]);

  const handleEnablePush = async () => {
    setPushError(null);
    setPushBusy(true);
    try {
      await subscribeToWebPush();
      playChime(true);
      setShowPushCard(false);
      void queryClient.invalidateQueries({ queryKey: ['customer', 'notifications'] });
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Could not enable alerts.');
      if (isPushSupported() && Notification.permission === 'denied') {
        setShowPushCard(false);
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleDismissPush = () => {
    try {
      window.localStorage.setItem(PUSH_PROMPT_DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage restrictions
    }
    setShowPushCard(false);
  };

  return (
    <>
      {!online && (
        <div
          role="status"
          className="fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex animate-fade-up items-center justify-center gap-2 bg-brand-black px-4 py-2 text-sm text-white lg:top-20"
        >
          <WifiOff className="size-4" aria-hidden /> You're offline — showing saved menu and info.
        </div>
      )}

      {native && otaUpdate ? (
        <div role="alert" className={`${toast} animate-fade-up border border-brand-green/40 bg-brand-black text-white`}>
          <div className="flex items-center gap-3">
            <RefreshCw className="size-5 shrink-0 text-brand-green" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">App update ready</p>
              <p className="truncate text-xs text-white/75">
                Version {otaUpdate.version} downloaded — restart to apply.
              </p>
            </div>
            <Button size="sm" onClick={() => void applyPendingOtaNow()}>
              Restart now
            </Button>
            <button
              type="button"
              onClick={() => setOtaUpdate(null)}
              aria-label="Dismiss"
              className="rounded-full p-1 text-white/60 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : !native && needRefresh ? (
        <div role="alert" className={`${toast} animate-fade-up bg-brand-black text-white`}>
          <div className="flex items-center gap-3">
            <RefreshCw className="size-5 shrink-0 text-brand-green" aria-hidden />
            <p className="flex-1 text-sm">A new version of Arbiter Coffee is available.</p>
            <Button size="sm" onClick={() => updateServiceWorker(true)}>
              Refresh
            </Button>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              aria-label="Dismiss"
              className="rounded-full p-1 text-white/60 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : !native && showPrompt ? (
        <div role="dialog" aria-label="Install app" className={`${toast} animate-fade-up border border-ink-100 bg-white`}>
          <div className="flex items-start gap-3">
            <img src="/icons/mark-color.png" alt="" className="size-12 shrink-0 rounded-xl bg-leaf-50 object-contain p-1.5" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-brand-black">Install Arbiter Coffee</p>
              {ios ? (
                <p className="mt-1 text-sm text-ink-500">
                  Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> then <strong>Add to Home Screen</strong>.
                </p>
              ) : (
                <p className="mt-1 text-sm text-ink-500">Faster ordering, instant alerts, works offline from your home screen.</p>
              )}
              {!ios && (
                <Button size="sm" className="mt-3" onClick={() => void install()}>
                  <Download className="size-4" aria-hidden /> Install
                </Button>
              )}
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              className="rounded-full p-1 text-ink-500 hover:bg-ink-100"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : !native && showPushCard ? (
        <div role="dialog" aria-label="Enable notifications" className={`${toast} animate-fade-up border border-brand-green/25 bg-white`}>
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-leaf-50 text-brand-green-dark">
              <BellRing className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-brand-black">
                {isStaffOrAdmin ? 'Turn on instant order alerts' : 'Turn on order & reward alerts'}
              </p>
              <p className="mt-1 text-sm text-ink-500">
                {isStaffOrAdmin
                  ? 'Get notified on this device the moment online or counter orders arrive.'
                  : 'Know the moment your coffee is ready and when you earn loyalty stamps.'}
              </p>
              {pushError && <p className="mt-1.5 text-xs font-medium text-red-600">{pushError}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" loading={pushBusy} onClick={() => void handleEnablePush()}>
                  Enable Alerts
                </Button>
                <Button size="sm" variant="ghost" disabled={pushBusy} onClick={handleDismissPush}>
                  Not now
                </Button>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissPush}
              aria-label="Dismiss"
              className="rounded-full p-1 text-ink-500 hover:bg-ink-100"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
