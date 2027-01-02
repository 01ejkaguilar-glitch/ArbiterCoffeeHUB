import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import {
  PushNotifications,
  type ActionPerformed,
  type Channel,
  type PermissionStatus,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import { TOKEN_KEY, postData } from '@/lib/api';
import { fetchPushStatus, isPushOptedOut, setPushOptedOut } from '@/lib/webPush';

export const NATIVE_PUSH_TOKEN_KEY = 'arbiter.native-push-token';
export const NATIVE_PUSH_RECEIVED_EVENT = 'arbiter:native-push-received';
export const NATIVE_PUSH_CHANGED_EVENT = 'arbiter:native-push-changed';

export interface NativePushReceivedDetail {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  type?: string;
}

export const ANDROID_NOTIFICATION_CHANNELS: readonly Channel[] = [
  {
    id: 'orders_updates',
    name: 'Order Updates',
    description: 'Order confirmations, prep updates, and ready-for-pickup alerts.',
    importance: 4, // High
    visibility: 1, // Public
    sound: 'default',
    vibration: true,
    lights: true,
  },
  {
    id: 'staff_orders',
    name: 'Incoming Staff & Admin Orders',
    description: 'Urgent heads-up alerts for new online/POS orders and customer inquiries.',
    importance: 5, // Max (heads-up)
    visibility: 1,
    sound: 'default',
    vibration: true,
    lights: true,
  },
  {
    id: 'promos_news',
    name: 'Rewards, Pass & News',
    description: 'Arbiter Pass milestones, loyalty rewards, announcements, and shift reminders.',
    importance: 3, // Default
    visibility: 0, // Private on lock screen
    sound: 'default',
    vibration: true,
  },
];

let listenersInitialized = false;
let listenersReadyPromise: Promise<void> | null = null;
let channelsCreated = false;
const listenerHandles: PluginListenerHandle[] = [];
let pendingTokenWaiter: {
  resolve: (token: string) => void;
  reject: (err: Error) => void;
  timer: number;
} | null = null;

function clearPendingTokenWaiter(): void {
  if (!pendingTokenWaiter) return;
  window.clearTimeout(pendingTokenWaiter.timer);
  pendingTokenWaiter = null;
}

function waitForNativeRegistration(timeoutMs = 8000): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    clearPendingTokenWaiter();
    const timer = window.setTimeout(() => {
      if (pendingTokenWaiter) {
        const current = pendingTokenWaiter;
        pendingTokenWaiter = null;
        current.reject(new Error('Timed out waiting for Firebase push registration. Please try again.'));
      }
    }, timeoutMs);
    pendingTokenWaiter = { resolve, reject, timer };
  });
}

function isNativeMobile(): boolean {
  const platform = Capacitor.getPlatform();
  return Capacitor.isNativePlatform() && (platform === 'android' || platform === 'ios');
}

/** Accepts only relative in-app routes starting with `/` (rejecting external URLs). */
export function sanitizeNotificationRoute(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return undefined;
  return trimmed;
}

export function getStoredNativePushToken(): string | null {
  try {
    return window.localStorage.getItem(NATIVE_PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredNativePushToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(NATIVE_PUSH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(NATIVE_PUSH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

function emitNativePushChanged(subscribed: boolean): void {
  window.dispatchEvent(
    new CustomEvent<{ subscribed: boolean }>(NATIVE_PUSH_CHANGED_EVENT, {
      detail: { subscribed },
    }),
  );
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (!isNativeMobile() || Capacitor.getPlatform() !== 'android' || channelsCreated) return;
  try {
    for (const channel of ANDROID_NOTIFICATION_CHANNELS) {
      await PushNotifications.createChannel(channel);
    }
    channelsCreated = true;
  } catch {
    // Ignore on unsupported devices/emulators
  }
}

async function syncTokenWithBackend(token: string): Promise<void> {
  if (!window.localStorage.getItem(TOKEN_KEY)) return;
  const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  let appVersion: string | undefined;
  try {
    const info = await App.getInfo();
    appVersion = info.version;
  } catch {
    // Optional metadata
  }

  await postData('/notifications/device-token', {
    token,
    platform,
    app_version: appVersion,
  });
}

function extractNotificationData(
  notification: PushNotificationSchema,
): Record<string, unknown> {
  return notification.data && typeof notification.data === 'object'
    ? (notification.data as Record<string, unknown>)
    : {};
}

/**
 * Registers native push listeners once at startup. Safe no-op on web browsers.
 */
export function initNativePushListeners(): Promise<void> {
  if (!isNativeMobile()) return Promise.resolve();
  if (listenersInitialized && listenersReadyPromise) return listenersReadyPromise;
  listenersInitialized = true;

  listenersReadyPromise = (async () => {
    try {
      await ensureAndroidNotificationChannels();

      const regHandle = await PushNotifications.addListener('registration', (token: Token) => {
        if (!token.value) return;
        setStoredNativePushToken(token.value);
        void syncTokenWithBackend(token.value)
          .then(() => {
            emitNativePushChanged(true);
            if (pendingTokenWaiter) {
              const waiter = pendingTokenWaiter;
              clearPendingTokenWaiter();
              waiter.resolve(token.value);
            }
          })
          .catch((err) => {
            emitNativePushChanged(false);
            if (pendingTokenWaiter) {
              const waiter = pendingTokenWaiter;
              clearPendingTokenWaiter();
              waiter.reject(
                err instanceof Error
                  ? err
                  : new Error('Failed to save device push registration on the server.'),
              );
            }
          });
      });
      listenerHandles.push(regHandle);

      const errHandle = await PushNotifications.addListener('registrationError', (err) => {
        emitNativePushChanged(false);
        if (pendingTokenWaiter) {
          const waiter = pendingTokenWaiter;
          clearPendingTokenWaiter();
          const detail =
            err && typeof err === 'object' && 'error' in err && typeof (err as { error?: unknown }).error === 'string'
              ? (err as { error: string }).error
              : 'Firebase push registration failed.';
          waiter.reject(new Error(detail));
        }
      });
      listenerHandles.push(errHandle);

      const recvHandle = await PushNotifications.addListener(
        'pushNotificationReceived',
        (notification: PushNotificationSchema) => {
          const data = extractNotificationData(notification);
          const detail: NativePushReceivedDetail = {
            title: notification.title ?? 'Arbiter Coffee Shop',
            body: notification.body ?? 'You have a new update.',
            url: sanitizeNotificationRoute(data.url),
            tag: typeof data.tag === 'string' ? data.tag : undefined,
            type: typeof data.type === 'string' ? data.type : undefined,
          };
          window.dispatchEvent(
            new CustomEvent<NativePushReceivedDetail>(NATIVE_PUSH_RECEIVED_EVENT, { detail }),
          );
        },
      );
      listenerHandles.push(recvHandle);

      const actionHandle = await PushNotifications.addListener(
        'pushNotificationActionPerformed',
        (action: ActionPerformed) => {
          const data = extractNotificationData(action.notification);
          const target = sanitizeNotificationRoute(data.url);
          if (target) {
            void import('@/app/router').then(({ router }) => router.navigate(target));
          }
        },
      );
      listenerHandles.push(actionHandle);
    } catch {
      // Ignore initialization errors when native push plugin is unavailable (e.g., older APK via OTA)
    }
  })();

  return listenersReadyPromise;
}

export async function getNativePushPermissionState(): Promise<'granted' | 'denied' | 'prompt'> {
  if (!isNativeMobile()) return 'denied';
  try {
    const status: PermissionStatus = await PushNotifications.checkPermissions();
    if (status.receive === 'granted') return 'granted';
    if (status.receive === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'denied';
  }
}

/**
 * Syncs native FCM push registration when backend FCM is configured and permission is granted
 * (or prompts the user when `promptIfNeeded` is true).
 */
export async function syncNativePushRegistration(options?: {
  promptIfNeeded?: boolean;
}): Promise<boolean> {
  if (!isNativeMobile()) return false;
  if (!options?.promptIfNeeded && isPushOptedOut()) return false;

  try {
    const status = await fetchPushStatus();
    if (!status.fcm_configured) {
      // Never call PushNotifications.register() when FCM isn't configured on the server/build yet
      return false;
    }

    await initNativePushListeners();

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== 'granted') {
      if (!options?.promptIfNeeded || perm.receive === 'denied') {
        return false;
      }
      perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') {
        return false;
      }
    }

    await ensureAndroidNotificationChannels();

    const stored = getStoredNativePushToken();
    if (stored) {
      await syncTokenWithBackend(stored);
      emitNativePushChanged(true);
    }

    await PushNotifications.register();
    return true;
  } catch {
    return false;
  }
}

export async function enableNativePush(): Promise<void> {
  if (!isNativeMobile()) {
    throw new Error('Native push notifications are only available in the mobile app.');
  }

  setPushOptedOut(false);

  const status = await fetchPushStatus();
  if (!status.fcm_configured) {
    throw new Error('Android push notifications (FCM) are not configured on the server yet.');
  }

  await initNativePushListeners();

  let perm = await PushNotifications.checkPermissions();
  if (perm.receive !== 'granted') {
    perm = await PushNotifications.requestPermissions();
    if (perm.receive !== 'granted') {
      throw new Error('Notification permission was denied. Enable it in Android Settings.');
    }
  }

  await ensureAndroidNotificationChannels();

  const stored = getStoredNativePushToken();
  if (stored) {
    await syncTokenWithBackend(stored);
    emitNativePushChanged(true);
    await PushNotifications.register();
    return;
  }

  const registrationDone = waitForNativeRegistration();
  try {
    await PushNotifications.register();
    await registrationDone;
  } catch (err) {
    clearPendingTokenWaiter();
    throw err;
  }
}

export async function disableNativePush(): Promise<void> {
  setPushOptedOut(true);
  const token = getStoredNativePushToken();
  try {
    if (token) {
      await postData('/notifications/device-token/remove', { token }).catch(() => {});
    }
    if (isNativeMobile()) {
      await PushNotifications.unregister().catch(() => {});
    }
  } finally {
    setStoredNativePushToken(null);
    emitNativePushChanged(false);
  }
}

/** Best-effort detach on logout so a shared device stops receiving the previous user's alerts. */
export async function detachNativePushOnLogout(): Promise<void> {
  const token = getStoredNativePushToken();
  try {
    if (token) {
      await postData('/notifications/device-token/remove', { token }).catch(() => {});
    }
    if (isNativeMobile()) {
      await PushNotifications.unregister().catch(() => {});
    }
  } catch {
    // Never block logout on push cleanup errors
  } finally {
    setStoredNativePushToken(null);
    emitNativePushChanged(false);
  }
}
