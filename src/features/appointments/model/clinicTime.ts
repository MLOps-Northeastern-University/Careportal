/**
 * Days and times in the clinic's time zone, whatever the browser's. A day is "YYYY-MM-DD"
 * and a clock time "HH:mm", both as the clinic's wall clock shows them.
 */

/** Until the Backend's availability says otherwise (it sends its zone with every day). */
export const DEFAULT_CLINIC_ZONE = 'America/New_York';

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsIn(date: Date, zone: string): Record<string, string> {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(zone, f);
  }
  return Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
}

/** The clinic's day that `date` falls on. */
export function dayIn(date: Date, zone: string): string {
  const p = partsIn(date, zone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** The clinic's clock at `date`, "09:30". */
export function clockIn(date: Date, zone: string): string {
  const p = partsIn(date, zone);
  return `${p.hour}:${p.minute}`;
}

/** The moment the clinic's clock shows `clock` on `day`. */
export function zonedTime(day: string, clock: string, zone: string): Date {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  const [h = 0, mi = 0] = clock.split(':').map(Number);
  const wanted = Date.UTC(y, m - 1, d, h, mi);
  let guess = wanted;
  // Twice, so a guess on the far side of a daylight saving change settles.
  for (let i = 0; i < 2; i++) {
    const p = partsIn(new Date(guess), zone);
    const n = (k: string) => Number(p[k] ?? 0);
    const shown = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
    guess += wanted - shown;
  }
  return new Date(guess);
}

const utcDay = (day: string) => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** 0 for Sunday to 6 for Saturday. */
export function weekdayOf(day: string): number {
  return utcDay(day).getUTCDay();
}

export function isWeekend(day: string): boolean {
  const w = weekdayOf(day);
  return w === 0 || w === 6;
}

export function addDays(day: string, days: number): string {
  const d = utcDay(day);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The first day of the month `day` is in. */
export function monthOf(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** The first day of the month after (or, with -1, before) `month`. */
export function addMonths(month: string, months: number): string {
  const d = utcDay(month);
  d.setUTCMonth(d.getUTCMonth() + months, 1);
  return d.toISOString().slice(0, 10);
}

/** "Mon 23 Nov" */
export function formatDay(day: string): string {
  return utcDay(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** "Monday 23 November" */
export function formatDayLong(day: string): string {
  return utcDay(day).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** "November 2026" */
export function formatMonth(month: string): string {
  return utcDay(month).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

/** "10:00 am" on the clinic's clock. */
export function formatClockIn(date: Date, zone: string): string {
  const [h = 0, m = 0] = clockIn(date, zone).split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** "9:00–9:30 am", or "11:30 am–12:00 pm" across noon, on the clinic's clock. */
export function formatRange(start: Date, end: Date, zone: string): string {
  const from = formatClockIn(start, zone);
  const to = formatClockIn(end, zone);
  return from.slice(-2) === to.slice(-2) ? `${from.slice(0, -3)}–${to}` : `${from}–${to}`;
}

/** The clinic's first weekday after `day`. */
export function nextOpenDay(day: string): string {
  let next = addDays(day, 1);
  while (isWeekend(next)) next = addDays(next, 1);
  return next;
}

/** The clinic's first weekday on or after today. */
export function firstOpenDay(now: Date, zone: string): string {
  let day = dayIn(now, zone);
  while (isWeekend(day)) day = addDays(day, 1);
  return day;
}

/** "New York" for America/New_York: how the clinic's zone is named to someone elsewhere. */
export function zoneCity(zone: string): string {
  return (zone.split('/').at(-1) ?? zone).replaceAll('_', ' ');
}

/** True when the browser keeps a different zone, so times need a label. */
export function browserIsElsewhere(zone: string): boolean {
  return Intl.DateTimeFormat().resolvedOptions().timeZone !== zone;
}
