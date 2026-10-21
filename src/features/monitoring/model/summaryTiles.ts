import { formatHours, formatPercent } from '@/lib/format';
import type { MonitoringSummary } from './monitoring';

/**
 * How a tile's number reads against what's expected. Shown with an icon and words,
 * never by colour alone.
 */
export type TileTone = 'neutral' | 'worse' | 'better' | 'data_issue';

export interface SummaryTile {
  id: 'off_time' | 'dyskinesia' | 'dose_adherence' | 'wear_time';
  label: string;
  /** Null when there isn't enough data yet. */
  value: string | null;
  detail: string;
  tone: TileTone;
}

// When a number is worth a clinician's attention. Kept in line with the Backend's
// flag rules (openapi/PROPOSED.md), so a tile and the list's flag never disagree.
const OFF_CHANGE_WORTH_NOTING_HOURS = 0.5;
const LOW_DOSE_ADHERENCE = 0.8;
const LOW_WEAR_TIME = 0.7;

/** "+1.3 h", "−0.4 h" (with a real minus sign), "0 h". */
export function formatSignedHours(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  if (rounded === 0) return formatHours(0);
  return `${rounded > 0 ? '+' : '−'}${formatHours(Math.abs(rounded))}`;
}

function offTimeTile({ offHoursPerDay, offHoursBaseline }: MonitoringSummary): SummaryTile {
  const tile = { id: 'off_time', label: 'Daily OFF time' } as const;
  if (offHoursPerDay === null) {
    return { ...tile, value: null, detail: 'Not enough data yet', tone: 'neutral' };
  }
  const value = formatHours(offHoursPerDay);
  if (offHoursBaseline === null) {
    return { ...tile, value, detail: 'No first-week baseline yet', tone: 'neutral' };
  }
  const change = offHoursPerDay - offHoursBaseline;
  const detail = `${formatSignedHours(change)} vs first week`;
  if (change >= OFF_CHANGE_WORTH_NOTING_HOURS) return { ...tile, value, detail, tone: 'worse' };
  if (change <= -OFF_CHANGE_WORTH_NOTING_HOURS) return { ...tile, value, detail, tone: 'better' };
  return { ...tile, value, detail, tone: 'neutral' };
}

/** The four headline tiles, in the order they're shown. */
export function summaryTiles(summary: MonitoringSummary): SummaryTile[] {
  const { dyskinesiaHoursPerDay, doseAdherence, wearTime } = summary;
  return [
    offTimeTile(summary),
    {
      id: 'dyskinesia',
      label: 'Daily dyskinesia',
      value: dyskinesiaHoursPerDay === null ? null : formatHours(dyskinesiaHoursPerDay),
      detail: dyskinesiaHoursPerDay === null ? 'Not enough data yet' : 'Likely dyskinesia',
      tone: 'neutral',
    },
    {
      id: 'dose_adherence',
      label: 'Dose adherence',
      value: doseAdherence === null ? null : formatPercent(doseAdherence),
      detail: doseAdherence === null ? 'Not enough data yet' : 'Logged within an hour of schedule',
      tone: doseAdherence !== null && doseAdherence < LOW_DOSE_ADHERENCE ? 'worse' : 'neutral',
    },
    {
      id: 'wear_time',
      label: 'Wear time',
      value: wearTime === null ? null : formatPercent(wearTime),
      detail: wearTime === null ? 'Not enough data yet' : 'Of waking hours',
      tone: wearTime !== null && wearTime < LOW_WEAR_TIME ? 'data_issue' : 'neutral',
    },
  ];
}
