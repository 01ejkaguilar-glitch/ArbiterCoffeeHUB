import { DAY_ORDER, SITE, type DayKey, type OperatingHours } from '@/config/brand';

export interface OpenStatus {
  isOpen: boolean;
  /** Short label, e.g. "Open now" / "Closed" */
  label: string;
  /** Detail, e.g. "Closes 9:00 PM" / "Opens Tue 9:00 AM" */
  detail: string;
  today: DayKey;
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
  const todayHours = hours[day];

  if (todayHours?.is_open) {
    const open = toMinutes(todayHours.open);
    const close = toMinutes(todayHours.close);
    if (minutes >= open && minutes < close) {
      return { isOpen: true, label: 'Open now', detail: `Closes ${formatTime(todayHours.close)}`, today: day };
    }
    if (minutes < open) {
      return { isOpen: false, label: 'Closed', detail: `Opens today ${formatTime(todayHours.open)}`, today: day };
    }
  }

  // Find the next open day (up to a week ahead)
  const idx = DAY_ORDER.indexOf(day);
  for (let i = 1; i <= 7; i++) {
    const next = DAY_ORDER[(idx + i) % 7];
    const h = hours[next];
    if (h?.is_open) {
      const when = i === 1 ? 'tomorrow' : SHORT[next];
      return { isOpen: false, label: 'Closed', detail: `Opens ${when} ${formatTime(h.open)}`, today: day };
    }
  }

  return { isOpen: false, label: 'Closed', detail: 'Temporarily closed', today: day };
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
