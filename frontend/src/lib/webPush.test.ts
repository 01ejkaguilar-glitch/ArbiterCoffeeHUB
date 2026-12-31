import { describe, expect, it } from 'vitest';
import { PUSH_OPT_OUT_KEY, isPushOptedOut, isPushSupported, setPushOptedOut, urlBase64ToUint8Array } from './webPush';

describe('webPush helpers', () => {
  it('decodes URL-safe base64 VAPID keys to a Uint8Array', () => {
    // "Hello" in base64url is "SGVsbG8"
    const bytes = urlBase64ToUint8Array('SGVsbG8');
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
  });

  it('reports false when running outside a browser window', () => {
    expect(isPushSupported()).toBe(false);
  });

  it('defaults push opt-out to false and persists changes safely', () => {
    expect(isPushOptedOut()).toBe(false);

    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };

    try {
      expect(isPushOptedOut()).toBe(false);
      setPushOptedOut(true);
      expect(store.get(PUSH_OPT_OUT_KEY)).toBe('true');
      expect(isPushOptedOut()).toBe(true);
      setPushOptedOut(false);
      expect(store.has(PUSH_OPT_OUT_KEY)).toBe(false);
      expect(isPushOptedOut()).toBe(false);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
