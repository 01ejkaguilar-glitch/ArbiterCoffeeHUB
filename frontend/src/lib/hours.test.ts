import { describe, expect, it } from 'vitest';
import { DEFAULT_HOURS, toTelHref } from '@/config/brand';
import { formatTime, getOpenStatus, summarizeHours } from './hours';

// Asia/Manila is UTC+8 with no DST, so UTC instants map predictably.
const manila = (iso: string) => new Date(`${iso}+08:00`);

describe('getOpenStatus', () => {
  it('is closed all day Monday and opens Tuesday 9 AM', () => {
    const s = getOpenStatus(DEFAULT_HOURS, manila('2026-12-07T12:00:00')); // Monday
    expect(s.isOpen).toBe(false);
    expect(s.detail).toBe('Opens tomorrow 9:00 AM');
  });

  it('is open Tuesday afternoon', () => {
    const s = getOpenStatus(DEFAULT_HOURS, manila('2026-12-08T15:30:00'));
    expect(s.isOpen).toBe(true);
    expect(s.detail).toBe('Closes 9:00 PM');
  });

  it('is closed before 9 AM and reports opening today', () => {
    const s = getOpenStatus(DEFAULT_HOURS, manila('2026-12-09T08:15:00'));
    expect(s.isOpen).toBe(false);
    expect(s.detail).toBe('Opens today 9:00 AM');
  });

  it('closes exactly at 9 PM; Sunday night rolls over Monday to Tuesday', () => {
    const s = getOpenStatus(DEFAULT_HOURS, manila('2026-12-13T21:00:00')); // Sunday
    expect(s.isOpen).toBe(false);
    expect(s.detail).toBe('Opens Tue 9:00 AM');
  });
});

describe('helpers', () => {
  it('formats times', () => {
    expect(formatTime('09:00')).toBe('9:00 AM');
    expect(formatTime('21:00')).toBe('9:00 PM');
    expect(formatTime('12:30')).toBe('12:30 PM');
  });

  it('summarizes the weekly schedule', () => {
    expect(summarizeHours(DEFAULT_HOURS)).toEqual([
      { days: 'Monday', time: 'Closed' },
      { days: 'Tuesday – Sunday', time: '9:00 AM – 9:00 PM' },
    ]);
  });

  it('builds a PH tel link', () => {
    expect(toTelHref('0977 278 8903')).toBe('tel:+639772788903');
  });
});
