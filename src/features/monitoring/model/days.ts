/*
 * Days and times of day in the patient's own time zone. A patient in New York
 * is OFF at 6 am their time, whichever time zone the clinician is in.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** The time zone this browser is set to, e.g. "America/New_York". */
export function browserTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone;
}
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const partsFormats = new Map<string, Intl.DateTimeFormat>();

function partsFormat(timeZone: string): Intl.DateTimeFormat {
  let format = partsFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    partsFormats.set(timeZone, format);
  }
  return format;
}

function partsIn(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    partsFormat(timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return parts as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>;
}

/** The day it is at `date` in `timeZone`: "2026-10-21". */
export function dayIn(date: Date, timeZone: string): string {
  const { year, month, day } = partsIn(date, timeZone);
  return `${year}-${month}-${day}`;
}

/** Minutes since midnight at `date` in `timeZone`: 7:30 am is 450. */
export function minutesIntoDay(date: Date, timeZone: string): number {
  const { hour, minute } = partsIn(date, timeZone);
  return Number(hour) * 60 + Number(minute);
}

function dayToUtcNoon(day: string): Date {
  const match = DAY_PATTERN.exec(day);
  if (!match) throw new RangeError(`Not a day: ${day}`);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
}

/** "2026-10-21" plus `days` days (negative goes back). */
export function addDays(day: string, days: number): string {
  // Noon UTC, so adding whole days never crosses a date line or a clock change.
  return new Date(dayToUtcNoon(day).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

const shortDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "2026-10-19" → "19 Oct". */
export function formatDay(day: string): string {
  return shortDay.format(dayToUtcNoon(day));
}

/** Whole days from one day to another: "2026-10-19" to "2026-10-21" is 2. */
export function daysBetween(from: string, to: string): number {
  return Math.round((dayToUtcNoon(to).getTime() - dayToUtcNoon(from).getTime()) / DAY_MS);
}

const weekdayDay = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "2026-10-19" → "Mon 19 Oct". */
export function formatWeekday(day: string): string {
  return weekdayDay.format(dayToUtcNoon(day)).replace(',', '');
}

/** "Today", "Yesterday" or "Mon 19 Oct", for a day on the timeline. */
export function nameDay(day: string, now: Date, timeZone: string): string {
  const name = describeDay(day, now, timeZone);
  return name === 'Today' || name === 'Yesterday' ? name : formatWeekday(day);
}

/** "Today", "Yesterday" or "19 Oct", from the patient's point of view. */
export function describeDay(day: string, now: Date, timeZone: string): string {
  const today = dayIn(now, timeZone);
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return formatDay(day);
}

export interface DayOption {
  day: string;
  label: string;
}

/**
 * The days a clinician can pick on the timeline: the latest `count` days with
 * data, newest first, never before the first day.
 */
export function recentDays(
  range: { firstDay: string; lastDay: string },
  now: Date,
  timeZone: string,
  count = 3,
): DayOption[] {
  const options: DayOption[] = [];
  for (let back = 0; back < count; back++) {
    const day = addDays(range.lastDay, -back);
    if (day < range.firstDay) break;
    options.push({ day, label: describeDay(day, now, timeZone) });
  }
  return options;
}
