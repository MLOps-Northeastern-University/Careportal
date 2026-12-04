import type { BackendSchemas, ProposedSchemas } from '@/api/schemas';
import type {
  DoseResponse,
  DoseResponsePoint,
  MonitoringDay,
  MonitoringSummary,
  MonitoringTrend,
  RawMovement,
} from '../model/monitoring';

/*
 * Backend shapes (snake_case, ISO strings) to the portal's own types. The only
 * code that knows both.
 */

const toDate = (iso: string) => new Date(iso);
const toDateOrNull = (iso: string | null) => (iso === null ? null : new Date(iso));

export function toMonitoringSummary(
  summary: BackendSchemas['MonitoringSummary'],
): MonitoringSummary {
  return {
    periodDays: summary.period_days,
    offHoursPerDay: summary.off_hours_per_day,
    offHoursBaseline: summary.off_hours_baseline,
    dyskinesiaHoursPerDay: summary.dyskinesia_hours_per_day,
    doseAdherence: summary.dose_adherence,
    wearTime: summary.wear_time,
    watchWrist: summary.watch_wrist,
    lastSyncedAt: toDateOrNull(summary.last_synced_at),
    timezone: summary.timezone,
    firstDay: summary.first_day,
    lastDay: summary.last_day,
  };
}

/*
 * The Backend gives each output on its own scale (p_off, p_dyskinetic, p_asleep, tremor_score).
 * A Backend from before that gives only the OFF likelihood times 4 (tremor, on 0–4): read as
 * the OFF likelihood, with no tremor or sleep, rather than as a tremor estimate it never was.
 */
const offFrom = (p: number | null | undefined, legacy: number) => p ?? legacy / 4;

export function toMonitoringDay(day: BackendSchemas['MonitoringDay']): MonitoringDay {
  const windows = day.windows;
  return {
    day: day.day,
    timezone: day.timezone,
    intervalMinutes: day.interval_minutes,
    offCutoff: day.off_cutoff,
    symptoms: day.symptoms.map((interval) => {
      const off = offFrom(interval.p_off, interval.tremor);
      // The older band (tremor_low, tremor_high) is the OFF likelihood's spread times 4.
      const spread = (interval.tremor_high - interval.tremor_low) / 8;
      return {
        start: toDate(interval.start),
        off,
        offLow: Math.max(0, off - spread),
        offHigh: Math.min(1, off + spread),
        dyskinesia: interval.p_dyskinetic ?? null,
        asleep: interval.p_asleep ?? null,
        tremor: interval.tremor_score ?? null,
        provisional: interval.provisional,
      };
    }),
    doses: day.doses.map((dose) => ({
      medicineName: dose.medicine_name,
      scheduledFor: dose.scheduled_for,
      takenAt: toDateOrNull(dose.taken_at),
      skipped: dose.skipped ?? false,
    })),
    checkIns: day.check_ins.map((checkIn) => ({
      requestedAt: toDate(checkIn.requested_at),
      answeredAt: toDateOrNull(checkIn.answered_at),
      kinesia: checkIn.kinesia ?? null,
      tremor: checkIn.tremor ?? null,
      asleep: checkIn.asleep ?? null,
    })),
    complete: day.complete,
    windows: windows
      ? {
          windowSeconds: windows.window_seconds,
          offsets: windows.offsets,
          off: windows.tremor.map((legacy, i) => offFrom(windows.p_off?.[i], legacy)),
          dyskinesia: windows.offsets.map((_, i) => windows.p_dyskinetic?.[i] ?? null),
          asleep: windows.offsets.map((_, i) => windows.p_asleep?.[i] ?? null),
          tremor: windows.offsets.map((_, i) => windows.tremor_score?.[i] ?? null),
        }
      : null,
  };
}

export function toMonitoringTrend(trend: BackendSchemas['MonitoringTrend']): MonitoringTrend {
  return {
    timezone: trend.timezone,
    offHoursBaseline: trend.off_hours_baseline,
    days: trend.days.map((day) => ({
      day: day.day,
      offHours: day.off_hours,
      dyskinesiaHours: day.dyskinesia_hours,
      wearTime: day.wear_time,
    })),
  };
}

function toDoseResponsePoint(point: BackendSchemas['DoseResponsePoint']): DoseResponsePoint {
  return {
    minutes: point.minutes,
    tremor: point.tremor,
    tremorLow: point.tremor_low,
    tremorHigh: point.tremor_high,
  };
}

export function toDoseResponse(response: BackendSchemas['DoseResponse']): DoseResponse {
  return {
    medicineName: response.medicine_name,
    periodDays: response.period_days,
    dosesCounted: response.doses_counted,
    offThreshold: response.off_threshold,
    points: response.points.map(toDoseResponsePoint),
    baselinePoints: response.baseline_points?.map(toDoseResponsePoint) ?? null,
  };
}

export function toRawMovement(raw: ProposedSchemas['RawMovement']): RawMovement {
  return {
    wrist: raw.wrist,
    rateHz: raw.rate_hz,
    intervalMs: raw.interval_ms,
    start: new Date(raw.start_ms),
    x: raw.x,
    y: raw.y,
    z: raw.z,
    chunks: raw.chunks.map((chunk) => ({
      clientId: chunk.client_id,
      start: toDate(chunk.start),
      end: toDate(chunk.end),
      samples: chunk.samples,
      rateHz: chunk.rate_hz,
      wornMinutes: chunk.worn_minutes,
      receivedAt: toDate(chunk.received_at),
    })),
  };
}
