import { describe, expect, it } from 'vitest';
import { DEFAULT_HOURS, toTelHref, type OperatingHours } from '@/config/brand';
import { formatTime, getOpenStatus, getUpcomingOverrides, summarizeHours } from './hours';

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

  it('applies active custom-hours overrides and auto-reverts after end_date', () => {
    const withOverride: OperatingHours = {
      ...DEFAULT_HOURS,
      temporary_schedules: [
        {
          id: 'fiesta',
          label: 'Fiesta Hours',
          start_date: '2026-12-08',
          end_date: '2026-12-08',
          is_open: true,
          open: '10:00',
          close: '23:00',
        },
      ],
    };

    const lateNight = getOpenStatus(withOverride, manila('2026-12-08T22:00:00'));
    expect(lateNight.isOpen).toBe(true);
    expect(lateNight.detail).toBe('Fiesta Hours · Closes 11:00 PM');
    expect(lateNight.activeOverride?.id).toBe('fiesta');

    const nextDay = getOpenStatus(withOverride, manila('2026-12-09T22:00:00'));
    expect(nextDay.isOpen).toBe(false);
    expect(nextDay.activeOverride).toBeNull();
  });

  it('skips multi-day temporary closures when finding the next open day', () => {
    const withClosure: OperatingHours = {
      ...DEFAULT_HOURS,
      temporary_schedules: [
        {
          id: 'holy-week',
          label: 'Holiday Closure',
          start_date: '2026-12-08', // Tuesday
          end_date: '2026-12-09', // Wednesday
          is_open: false,
          open: '00:00',
          close: '00:00',
        },
      ],
    };

    const tue = getOpenStatus(withClosure, manila('2026-12-08T12:00:00'));
    expect(tue.isOpen).toBe(false);
    expect(tue.detail).toBe('Holiday Closure · Opens Thu 9:00 AM');
  });
});

describe('getUpcomingOverrides', () => {
  it('returns active-today and upcoming overrides within 14 days only', () => {
    const hours: OperatingHours = {
      ...DEFAULT_HOURS,
      temporary_schedules: [
        { id: 'past', label: 'Past Event', start_date: '2026-12-01', end_date: '2026-12-02', is_open: false, open: '00:00', close: '00:00' },
        { id: 'today', label: 'Today Special', start_date: '2026-12-08', end_date: '2026-12-08', is_open: true, open: '10:00', close: '20:00' },
        { id: 'soon', label: 'Next Week', start_date: '2026-12-15', end_date: '2026-12-16', is_open: false, open: '00:00', close: '00:00' },
        { id: 'far', label: 'Next Month', start_date: '2027-01-20', end_date: '2027-01-20', is_open: false, open: '00:00', close: '00:00' },
      ],
    };

    const res = getUpcomingOverrides(hours, manila('2026-12-08T10:00:00'), 14);
    expect(res.map((r) => r.override.id)).toEqual(['today', 'soon']);
    expect(res[0].isActiveToday).toBe(true);
    expect(res[1].isActiveToday).toBe(false);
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
