import { useSyncExternalStore } from 'react';
import { isNativeApp } from '@/lib/nativeApp';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'arbiter.install-dismissed';
const DISMISS_COOLDOWN_MS = 3 * 864e5; // 3 days

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeApp()) return true;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function readDismissed(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) ?? 0);
    return dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

interface PwaInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  installed: boolean;
  ios: boolean;
  dismissed: boolean;
  iosReady: boolean;
  forceOpen: boolean;
}

let state: PwaInstallState = {
  deferredPrompt: null,
  installed: false,
  ios: false,
  dismissed: false,
  iosReady: false,
  forceOpen: false,
};

let initialized = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(patch: Partial<PwaInstallState>) {
  state = { ...state, ...patch };
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): PwaInstallState {
  return state;
}

/**
 * Captures the browser's `beforeinstallprompt` event as early as possible so
 * the install card can appear immediately on a visitor's first visit.
 */
export function initPwaInstallCapture(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  const ios = isIosDevice();
  const installed = isStandalone();
  const dismissed = readDismissed();

  state = {
    ...state,
    ios,
    installed,
    dismissed,
  };

  if (installed) return;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    setState({ deferredPrompt: e as BeforeInstallPromptEvent });
  });

  window.addEventListener('appinstalled', () => {
    setState({ installed: true, deferredPrompt: null, forceOpen: false });
  });

  if (ios && !dismissed) {
    window.setTimeout(() => {
      if (!state.installed) {
        setState({ iosReady: true });
      }
    }, 1000);
  }
}

async function triggerInstall(): Promise<void> {
  if (state.deferredPrompt) {
    const promptEvent = state.deferredPrompt;
    await promptEvent.prompt();
    await promptEvent.userChoice.catch(() => {});
    setState({ deferredPrompt: null, forceOpen: false });
    return;
  }

  if (state.ios && !state.installed) {
    setState({ forceOpen: true });
  }
}

function dismissPrompt(): void {
  try {
    window.localStorage?.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota/privacy restrictions
  }
  setState({ dismissed: true, forceOpen: false });
}

function reopenPrompt(): void {
  if (!state.installed) {
    setState({ forceOpen: true });
  }
}

export function usePwaInstall() {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const canInstall = !snap.installed && (Boolean(snap.deferredPrompt) || snap.ios);
  const showPrompt =
    !snap.installed &&
    (snap.forceOpen || (!snap.dismissed && (Boolean(snap.deferredPrompt) || (snap.ios && snap.iosReady))));

  return {
    canInstall,
    showPrompt,
    ios: snap.ios,
    installed: snap.installed,
    install: triggerInstall,
    dismiss: dismissPrompt,
    reopen: reopenPrompt,
  };
}
