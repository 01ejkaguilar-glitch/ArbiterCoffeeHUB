import { describe, expect, it } from 'vitest';
import { classifyNotificationCategory } from './notificationCategory';

describe('classifyNotificationCategory', () => {
  it('classifies order types and order status text as orders', () => {
    expect(
      classifyNotificationCategory({
        type: 'new_order',
        title: 'Incoming Sale',
        message: 'Check POS',
      }),
    ).toBe('orders');

    expect(
      classifyNotificationCategory({
        type: 'info',
        title: 'Update',
        message: 'Your order #ARB-102 is ready for pickup.',
      }),
    ).toBe('orders');
  });

  it('classifies VIP, Arbiter Pass, birth-month drink, and loyalty stamps as rewards', () => {
    expect(
      classifyNotificationCategory({
        type: 'info',
        title: 'Happy Birth Month!',
        message: 'Your complimentary VIP drink is ready to claim.',
      }),
    ).toBe('rewards');

    expect(
      classifyNotificationCategory({
        type: 'loyalty_stamp',
        title: 'Stamp Earned',
        message: 'Only 1 stamp left for a free coffee.',
      }),
    ).toBe('rewards');

    expect(
      classifyNotificationCategory({
        type: 'info',
        title: 'Arbiter Pass Activated',
        message: 'Enjoy 5% off every order for 1 year.',
      }),
    ).toBe('rewards');
  });

  it('classifies staff operational alerts and low-stock notices as staff', () => {
    expect(
      classifyNotificationCategory({
        type: 'low_stock',
        title: 'Beans running low',
        message: 'Oat milk has 2 cartons left.',
      }),
    ).toBe('staff');

    expect(
      classifyNotificationCategory({
        type: 'info',
        title: 'Pre-shift Reminder',
        message: 'Your shift starts in 30 minutes. Please clock in on time.',
      }),
    ).toBe('staff');

    expect(
      classifyNotificationCategory({
        type: 'contact_submission',
        title: 'Message received',
        message: 'Customer reached out via website.',
      }),
    ).toBe('staff');
  });

  it('classifies announcements, promos, and featured origins as news', () => {
    expect(
      classifyNotificationCategory({
        type: 'announcement',
        title: 'New Holiday Menu',
        message: 'Try our limited peppermint mocha this season.',
      }),
    ).toBe('news');

    expect(
      classifyNotificationCategory({
        type: 'featured_origin',
        title: 'Today on Bar',
        message: 'Ethiopia Yirgacheffe is now pouring.',
      }),
    ).toBe('news');
  });
});
