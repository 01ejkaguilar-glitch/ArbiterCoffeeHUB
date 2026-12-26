import { describe, expect, it } from 'vitest';
import { ensureUrl } from '@/config/brand';
import { toList } from './api';
import { NOTIFICATION_SOUND_KEY, excerpt, formatDateTime, formatPrice, isNotificationSoundEnabled, setNotificationSoundEnabled } from './utils';

describe('toList', () => {
  it('handles raw arrays and nested Laravel paginators', () => {
    expect(toList([1, 2])).toEqual([1, 2]);
    expect(toList({ data: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(toList({ data: { data: [{ id: 1 }], current_page: 1 } })).toEqual([{ id: 1 }]);
    expect(toList(null)).toEqual([]);
  });
});

describe('formatPrice', () => {
  it('formats PHP currency strings and numbers', () => {
    expect(formatPrice(150)).toContain('150');
    expect(formatPrice('185.50')).toContain('185.5');
    expect(formatPrice(null)).toContain('0');
  });
});

describe('excerpt', () => {
  it('strips html tags and truncates long strings cleanly', () => {
    expect(excerpt('<p>Hello <strong>world</strong></p>', 50)).toBe('Hello world');
    expect(excerpt('A'.repeat(20), 10)).toBe('AAAAAAAAAA…');
  });
});

describe('formatDateTime', () => {
  it('formats ISO timestamps in Asia/Manila date and time', () => {
    const out = formatDateTime('2026-12-07T01:30:00.000000Z');
    expect(out).toContain('Dec');
    expect(out).toContain('9:30');
    expect(formatDateTime(null)).toBe('');
  });
});

describe('ensureUrl', () => {
  it('prepends https:// when missing', () => {
    expect(ensureUrl('instagram.com/arbitercoffee.ph')).toBe('https://instagram.com/arbitercoffee.ph');
    expect(ensureUrl('https://tiktok.com/@arbitercoffee.ph')).toBe('https://tiktok.com/@arbitercoffee.ph');
    expect(ensureUrl(undefined)).toBeUndefined();
  });
});

describe('notification sound preference', () => {
  it('defaults to true when window/localStorage is unavailable and persists toggle when stubbed', () => {
    expect(isNotificationSoundEnabled()).toBe(true);

    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };
    try {
      expect(isNotificationSoundEnabled()).toBe(true);
      setNotificationSoundEnabled(false);
      expect(store.get(NOTIFICATION_SOUND_KEY)).toBe('false');
      expect(isNotificationSoundEnabled()).toBe(false);
      setNotificationSoundEnabled(true);
      expect(store.get(NOTIFICATION_SOUND_KEY)).toBe('true');
      expect(isNotificationSoundEnabled()).toBe(true);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
