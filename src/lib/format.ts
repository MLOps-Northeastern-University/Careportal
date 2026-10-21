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
