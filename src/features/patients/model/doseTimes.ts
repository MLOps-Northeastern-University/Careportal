/*
 * Dose times. The Backend stores them as 24-hour "HH:MM" in the patient's own
 * time of day ("07:00" means 7 am wherever the patient is), and shows them as
 * "7 am". Staff can type either form.
 */

const STORED_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const TYPED_TIME = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i;

/** "07:00" → "7 am", "15:30" → "3:30 pm", "00:00" → "12 am". */
export function formatDoseTime(time: string): string {
  const match = STORED_TIME.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  const minutes = match[2] ?? '00';
  const suffix = hours < 12 ? 'am' : 'pm';
  const hour12 = hours % 12 || 12;
  return minutes === '00' ? `${hour12} ${suffix}` : `${hour12}:${minutes} ${suffix}`;
}

/** "7 am, 11 am, 3 pm, 7 pm" */
export function describeDoseTimes(times: readonly string[]): string {
  return times.map(formatDoseTime).join(', ');
}

/**
 * One typed time as the Backend stores it: "7:00", "07:00", "7 am" and "7:30pm"
 * all work. A bare number ("7") is ambiguous without am/pm, so it's refused.
 * Returns null for anything that isn't a time.
 */
export function parseDoseTime(typed: string): string | null {
  const match = TYPED_TIME.exec(typed.trim());
  if (!match) return null;
  const [, hourText = '', minuteText, suffix] = match;
  if (minuteText === undefined && suffix === undefined) return null;

  let hours = Number(hourText);
  const minutes = Number(minuteText ?? '0');
  if (minutes > 59) return null;
  if (suffix) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (suffix.toLowerCase() === 'pm' ? 12 : 0);
  } else if (hours > 23) {
    return null;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * A list of typed times, separated by commas: "7 am, 11:00, 15:00". Returns them
 * in order with repeats removed, or the first part that isn't a time.
 */
export function parseDoseTimes(
  typed: string,
): { ok: true; times: string[] } | { ok: false; invalid: string } {
  const parts = typed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const times = new Set<string>();
  for (const part of parts) {
    const time = parseDoseTime(part);
    if (time === null) return { ok: false, invalid: part };
    times.add(time);
  }
  return { ok: true, times: [...times].sort() };
}
