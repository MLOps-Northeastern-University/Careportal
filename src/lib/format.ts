const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const wholePercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });

/** 1.25 → "1.3 h" */
export function formatHours(hours: number): string {
  return `${oneDecimal.format(hours)} h`;
}

/** 0.29 → "29%". Takes a fraction between 0 and 1. */
export function formatPercent(fraction: number): string {
  return wholePercent.format(fraction);
}

const ratePercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });

/** For small rates, where whole percent would round to 0: 0.003 → "0.3%". */
export function formatRate(fraction: number): string {
  return ratePercent.format(fraction);
}

// Day before month ("29 Oct"), as on the clinic's paper forms, and lower-case "3:00 pm".
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const dayMonthYear = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeOfDay = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "29 Oct" this year, "29 Oct 2025" in any other year. */
export function formatDate(date: Date, now = new Date()): string {
  return date.getFullYear() === now.getFullYear()
    ? dayMonth.format(date)
    : dayMonthYear.format(date);
}

/** "3:00 pm" */
export function formatClock(date: Date): string {
  return timeOfDay.format(date);
}

/** "24 Oct, 3:00 pm" */
export function formatDateTime(date: Date, now = new Date()): string {
  return `${formatDate(date, now)}, ${timeOfDay.format(date)}`;
}

/** Minutes since midnight as a clock time: 420 → "7 am", 930 → "3:30 pm", 0 → "12 am". */
export function formatTimeOfDay(minutesIntoDay: number): string {
  const total = ((Math.round(minutesIntoDay) % 1440) + 1440) % 1440;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const suffix = hours < 12 ? 'am' : 'pm';
  const hour12 = hours % 12 || 12;
  return minutes === 0
    ? `${hour12} ${suffix}`
    : `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

const relative = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto', style: 'short' });
const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', Number.POSITIVE_INFINITY],
];

/** How long ago: "just now", "6 min ago", "2 hr ago", "yesterday", "3 days ago". */
export function formatTimeAgo(date: Date, now = new Date()): string {
  let amount = (now.getTime() - date.getTime()) / 60_000;
  if (amount < 1) return 'just now';
  for (const [unit, perNext] of RELATIVE_STEPS) {
    if (amount < perNext) return relative.format(-Math.floor(amount), unit);
    amount /= perNext;
  }
  return relative.format(-Math.floor(amount), 'week');
}

/** "Maria Alvarez" → "MA": something to scan for besides the name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}
