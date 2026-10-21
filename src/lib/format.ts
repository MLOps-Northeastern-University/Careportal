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

/** "24 Oct, 3:00 pm" */
export function formatDateTime(date: Date, now = new Date()): string {
  return `${formatDate(date, now)}, ${timeOfDay.format(date)}`;
}
