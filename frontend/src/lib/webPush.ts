import { api, getData, postData } from '@/lib/api';

export interface PushStatusData {
  subscribed: boolean;
  count: number;
  vapid_configured: boolean;
  native_subscribed?: boolean;
  native_count?: number;
  fcm_configured?: boolean;
}

export const PUSH_OPT_OUT_KEY = 'arbiter.push-opted-out';

export function isPushOptedOut(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(PUSH_OPT_OUT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setPushOptedOut(optedOut: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (optedOut) {
      window.localStorage.setItem(PUSH_OPT_OUT_KEY, 'true');
    } else {
      window.localStorage.removeItem(PUSH_OPT_OUT_KEY);
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** Converts URL-safe base64 VAPID public key into a Uint8Array for PushManager.subscribe(). */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export async function getBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function fetchPushStatus(): Promise<PushStatusData> {
  return getData<PushStatusData>('/notifications/subscription-status');
}

export async function fetchVapidPublicKey(): Promise<string | null> {
  const res = await api.get<{ publicKey?: string; data?: { publicKey?: string } }>('/notifications/vapid-key');
  return res.data.publicKey ?? res.data.data?.publicKey ?? null;
}

async function ensureBrowserSubscriptionAndSync(): Promise<PushSubscription> {
  const publicKey = await fetchVapidPublicKey();
  if (!publicKey) {
    throw new Error('Server VAPID key is not configured yet.');
  }

  const reg = await navigator.serviceWorker.ready;
  const appServerKey = urlBase64ToUint8Array(publicKey);
  let existing = await reg.pushManager.getSubscription();
  if (existing?.options?.applicationServerKey) {
    const existingBytes = new Uint8Array(existing.options.applicationServerKey);
    const sameKey =
      existingBytes.length === appServerKey.length &&
      existingBytes.every((b, i) => b === appServerKey[i]);
    if (!sameKey) {
      await existing.unsubscribe().catch(() => {});
      existing = null;
    }
  }
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey,
    }));

  const json = sub.toJSON();
  await postData('/notifications/subscribe', {
    endpoint: sub.endpoint,
    keys: {
      p256dh: json.keys?.p256dh ?? '',
      auth: json.keys?.auth ?? '',
    },
    content_encoding: 'aes128gcm',
  });

  return sub;
}

export async function subscribeToWebPush(): Promise<PushSubscription> {
  if (!isPushSupported()) {
    throw new Error('Push notifications are not supported on this browser.');
  }

  setPushOptedOut(false);

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }

  return ensureBrowserSubscriptionAndSync();
}

/**
 * Silently syncs a Web Push subscription on login/mount when the browser already
 * has Notification permission granted and the user has not manually opted out.
 */
export async function syncGrantedPushSubscription(): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== 'granted' || isPushOptedOut()) {
    return false;
  }

  try {
    const [status, browserSub] = await Promise.all([
      fetchPushStatus(),
      getBrowserPushSubscription(),
    ]);
    if (!status.vapid_configured) return false;
    if (browserSub && status.subscribed) return true;

    await ensureBrowserSubscriptionAndSync();
    return true;
  } catch {
    return false;
  }
}

export interface TestPushResult {
  sent: number;
  failed: number;
  expired: number;
}

export function isIosNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !standalone;
}

export async function sendTestPush(channel?: 'all' | 'web' | 'native'): Promise<TestPushResult> {
  const res = await postData<TestPushResult>('/notifications/test-push', channel ? { channel } : {});
  return res.data;
}

export async function unsubscribeFromWebPush(): Promise<void> {
  setPushOptedOut(true);
  const sub = await getBrowserPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe();
  await postData('/notifications/unsubscribe', { endpoint });
}

/** Best-effort detach on logout so a shared browser stops receiving the previous user's alerts. */
export async function detachPushSubscriptionOnLogout(): Promise<void> {
  try {
    const sub = await getBrowserPushSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await postData('/notifications/unsubscribe', { endpoint }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  } catch {
    // Never block logout on push cleanup errors
  }
}
