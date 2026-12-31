import { describe, expect, it } from 'vitest';
import {
  ANDROID_NOTIFICATION_CHANNELS,
  sanitizeNotificationRoute,
} from '@/lib/nativePush';

describe('nativePush helpers', () => {
  it('defines the 3 Android notification channels', () => {
    const ids = ANDROID_NOTIFICATION_CHANNELS.map((c) => c.id);
    expect(ids).toEqual(['orders_updates', 'staff_orders', 'promos_news']);
    expect(ANDROID_NOTIFICATION_CHANNELS.find((c) => c.id === 'staff_orders')?.importance).toBe(5);
    expect(ANDROID_NOTIFICATION_CHANNELS.find((c) => c.id === 'orders_updates')?.importance).toBe(4);
  });

  it('sanitizes notification tap routes to relative in-app paths only', () => {
    expect(sanitizeNotificationRoute('/orders/42')).toBe('/orders/42');
    expect(sanitizeNotificationRoute(' /staff/barista ')).toBe('/staff/barista');
    expect(sanitizeNotificationRoute('https://evil.example.com/phish')).toBeUndefined();
    expect(sanitizeNotificationRoute('//evil.example.com/phish')).toBeUndefined();
    expect(sanitizeNotificationRoute('javascript:alert(1)')).toBeUndefined();
    expect(sanitizeNotificationRoute('')).toBeUndefined();
    expect(sanitizeNotificationRoute(undefined)).toBeUndefined();
  });
});
