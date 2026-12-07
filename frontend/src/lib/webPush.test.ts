import { describe, expect, it } from 'vitest';
import { isPushSupported, urlBase64ToUint8Array } from './webPush';

describe('webPush helpers', () => {
  it('decodes URL-safe base64 VAPID keys to a Uint8Array', () => {
    // "Hello" in base64url is "SGVsbG8"
    const bytes = urlBase64ToUint8Array('SGVsbG8');
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);
  });

  it('reports false when running outside a browser window', () => {
    expect(isPushSupported()).toBe(false);
  });
});
