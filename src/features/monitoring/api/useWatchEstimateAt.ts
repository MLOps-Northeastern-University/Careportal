import { dayIn } from '../model/days';
import type { SymptomInterval } from '../model/monitoring';
import { useMonitoringDay, useMonitoringSummary } from './queries';

export type WatchEstimate =
  | { status: 'loading' }
  /** No watch data for that moment: before or after monitoring, or the watch was off. */
  | { status: 'none' }
  | { status: 'found'; interval: SymptomInterval; timezone: string };

/**
 * What the watch estimated at one moment, e.g. when a clinician rated tremor at a
 * visit. Comparing the two is how the watch model is checked against clinicians.
 */
export function useWatchEstimateAt(patientId: string, at: Date | null): WatchEstimate {
  const summary = useMonitoringSummary(patientId, at !== null);
  const info = summary.data;
  const day = at && info ? dayIn(at, info.timezone) : null;
  const inRange =
    day !== null &&
    info?.firstDay != null &&
    info.lastDay != null &&
    day >= info.firstDay &&
    day <= info.lastDay;
  const dayQuery = useMonitoringDay(patientId, inRange ? day : null);

  if (!at || summary.isError) return { status: 'none' };
  if (summary.isPending) return { status: 'loading' };
  if (!inRange || !info) return { status: 'none' };
  // While another day is shown elsewhere, the cache may hold it as a placeholder.
  if (!dayQuery.data || dayQuery.data.day !== day) {
    return dayQuery.isError ? { status: 'none' } : { status: 'loading' };
  }

  const time = at.getTime();
  const intervalMs = dayQuery.data.intervalMinutes * 60_000;
  const interval = dayQuery.data.symptoms.find(
    (s) => s.start.getTime() <= time && time < s.start.getTime() + intervalMs,
  );
  return interval ? { status: 'found', interval, timezone: info.timezone } : { status: 'none' };
}
