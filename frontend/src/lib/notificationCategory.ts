import type { AppNotification } from '@/types/api';

export type NotificationCategory = 'orders' | 'rewards' | 'staff' | 'news';

const ORDER_TYPES = new Set([
  'new_order',
  'order_status',
  'order_ready',
  'order_created',
  'order_completed',
  'order_cancelled',
]);

const STAFF_TYPES = new Set([
  'low_stock',
  'contact_submission',
  'inquiry_submission',
  'shift_reminder',
  'task_reminder',
  'attendance',
]);

export function classifyNotificationCategory(
  n: Pick<AppNotification, 'type' | 'title' | 'message'>,
): NotificationCategory {
  const type = (n.type || '').toLowerCase().trim();
  const text = `${type} ${n.title || ''} ${n.message || ''}`.toLowerCase();

  if (ORDER_TYPES.has(type)) return 'orders';
  if (STAFF_TYPES.has(type)) return 'staff';

  if (
    text.includes('vip') ||
    text.includes('arbiter pass') ||
    text.includes('birth month') ||
    text.includes('birth-month') ||
    text.includes('stamp') ||
    text.includes('loyalty') ||
    text.includes('free drink') ||
    text.includes('free snack') ||
    text.includes('reward')
  ) {
    return 'rewards';
  }

  if (
    text.includes('shift') ||
    text.includes('clock in') ||
    text.includes('clock out') ||
    text.includes('leave request') ||
    text.includes('low stock') ||
    text.includes('stock check') ||
    text.includes('reorder') ||
    text.includes('assigned task') ||
    text.includes('contact form') ||
    text.includes('new inquiry')
  ) {
    return 'staff';
  }

  if (
    text.includes('order #') ||
    text.includes('order ') ||
    text.includes('out for delivery') ||
    text.includes('ready for pickup') ||
    text.includes('being prepared') ||
    text.includes('being brewed')
  ) {
    return 'orders';
  }

  return 'news';
}
