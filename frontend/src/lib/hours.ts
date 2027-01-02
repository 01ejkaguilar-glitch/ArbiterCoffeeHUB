import {
  DAY_ORDER,
  SITE,
  type DayKey,
  type OperatingHours,
  type TemporaryScheduleOverride,
} from '@/config/brand';

export interface OpenStatus {
  isOpen: boolean;
  /** Short label, e.g. "Open now" / "Closed" */
  label: string;
  /** Detail, e.g. "Closes 9:00 PM" / "Opens Tue 9:00 AM" */
  detail: string;
  today: DayKey;
  todayIso: string;
  activeOverride: TemporaryScheduleOverride | null;
}

const SHORT: Record<DayKey, string> = {
  monday: 'Mon',
  tuesday: 'Tue',
  wednesday: 'Wed',
  thursday: 'Thu',
  friday: 'Fri',
  saturday: 'Sat',
  sunday: 'Sun',
};

export const DAY_LABEL: Record<DayKey, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

/** "21:00" -> "9:00 PM" */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')} ${period}`;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** Current YYYY-MM-DD date string in the shop's timezone (Asia/Manila). */
export function shopDateIso(now: Date = new Date(), timeZone: string = SITE.timezone): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Add calendar days to a YYYY-MM-DD string (timezone-neutral UTC math). */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Format "2027-04-02" or "2027-04-02 – 2027-04-04" as "Apr 2" or "Apr 2 – Apr 4". */
export function formatDateRangeLabel(startDate: string, endDate: string): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(dt);
  };
  return startDate === endDate ? fmt(startDate) : `${fmt(startDate)} – ${fmt(endDate)}`;
}

function dayKeyForIsoDate(isoDate: string): DayKey {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const names: DayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return names[dt.getUTCDay()];
}

function isoSpanDays(startDate: string, endDate: string): number {
  const [y1, m1, d1] = startDate.split('-').map(Number);
  const [y2, m2, d2] = endDate.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** Find the best matching override for a YYYY-MM-DD date (narrowest span wins on overlap). */
export function findOverrideForDate(
  overrides: TemporaryScheduleOverride[] | undefined,
  isoDate: string,
): TemporaryScheduleOverride | null {
  if (!Array.isArray(overrides) || overrides.length === 0) return null;
  let best: TemporaryScheduleOverride | null = null;
  let bestSpan = Number.POSITIVE_INFINITY;
  for (const ov of overrides) {
    if (ov.start_date <= isoDate && ov.end_date >= isoDate) {
      const span = isoSpanDays(ov.start_date, ov.end_date);
      if (best === null || span <= bestSpan) {
        best = ov;
        bestSpan = span;
      }
    }
  }
  return best;
}

/** Active-today or upcoming overrides within `windowDays` days (default 14). */
export function getUpcomingOverrides(
  hours: OperatingHours,
  now: Date = new Date(),
  windowDays = 14,
): Array<{ override: TemporaryScheduleOverride; isActiveToday: boolean }> {
  const list = hours.temporary_schedules;
  if (!Array.isArray(list) || list.length === 0) return [];
  const todayIso = shopDateIso(now);
  const horizonIso = addDaysIso(todayIso, windowDays);

  return list
    .filter((ov) => ov.end_date >= todayIso && ov.start_date <= horizonIso)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.end_date.localeCompare(b.end_date))
    .map((override) => ({
      override,
      isActiveToday: override.start_date <= todayIso && override.end_date >= todayIso,
    }));
}

/** Day + minutes-since-midnight in the shop's timezone (Asia/Manila). */
export function shopClock(now: Date, timeZone: string = SITE.timezone): { day: DayKey; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = get('weekday').toLowerCase() as DayKey;
  const minutes = Number(get('hour')) * 60 + Number(get('minute'));
  return { day, minutes };
}

export function getOpenStatus(hours: OperatingHours, now: Date = new Date()): OpenStatus {
  const { day, minutes } = shopClock(now);
  const todayIso = shopDateIso(now);
  const activeOverride = findOverrideForDate(hours.temporary_schedules, todayIso);
  const todayHours = activeOverride
    ? { is_open: activeOverride.is_open, open: activeOverride.open, close: activeOverride.close }
    : hours[day];

  if (todayHours?.is_open) {
    const open = toMinutes(todayHours.open);
    const close = toMinutes(todayHours.close);
    if (minutes >= open && minutes < close) {
      const detail = activeOverride
        ? `${activeOverride.label} · Closes ${formatTime(todayHours.close)}`
        : `Closes ${formatTime(todayHours.close)}`;
      return { isOpen: true, label: 'Open now', detail, today: day, todayIso, activeOverride };
    }
    if (minutes < open) {
      const detail = activeOverride
        ? `${activeOverride.label} · Opens today ${formatTime(todayHours.open)}`
        : `Opens today ${formatTime(todayHours.open)}`;
      return { isOpen: false, label: 'Closed', detail, today: day, todayIso, activeOverride };
    }
  }

  // Find the next open day up to 14 days ahead, skipping temporary closures
  for (let i = 1; i <= 14; i++) {
    const nextIso = addDaysIso(todayIso, i);
    const nextOverride = findOverrideForDate(hours.temporary_schedules, nextIso);
    const nextDay = dayKeyForIsoDate(nextIso);
    const h = nextOverride
      ? { is_open: nextOverride.is_open, open: nextOverride.open, close: nextOverride.close }
      : hours[nextDay];
    if (h?.is_open) {
      const when = i === 1 ? 'tomorrow' : i < 7 ? SHORT[nextDay] : formatDateRangeLabel(nextIso, nextIso);
      const nextText = `Opens ${when} ${formatTime(h.open)}`;
      const detail = activeOverride && !activeOverride.is_open
        ? `${activeOverride.label} · ${nextText}`
        : nextText;
      return { isOpen: false, label: 'Closed', detail, today: day, todayIso, activeOverride };
    }
  }

  return {
    isOpen: false,
    label: 'Closed',
    detail: activeOverride ? activeOverride.label : 'Temporarily closed',
    today: day,
    todayIso,
    activeOverride,
  };
}

/** Groups consecutive days with identical hours: "Tue – Sun: 9:00 AM – 9:00 PM". */
export function summarizeHours(hours: OperatingHours): { days: string; time: string }[] {
  const rows: { days: string; time: string }[] = [];
  let start = 0;
  const keyOf = (d: DayKey) => {
    const h = hours[d];
    return h?.is_open ? `${formatTime(h.open)} – ${formatTime(h.close)}` : 'Closed';
  };
  for (let i = 1; i <= DAY_ORDER.length; i++) {
    if (i === DAY_ORDER.length || keyOf(DAY_ORDER[i]) !== keyOf(DAY_ORDER[start])) {
      const a = DAY_LABEL[DAY_ORDER[start]];
      const b = DAY_LABEL[DAY_ORDER[i - 1]];
      rows.push({ days: start === i - 1 ? a : `${a} – ${b}`, time: keyOf(DAY_ORDER[start]) });
      start = i;
    }
  }
  return rows;
}
