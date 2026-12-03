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

export function toMonitoringDay(day: BackendSchemas['MonitoringDay']): MonitoringDay {
  return {
    day: day.day,
    timezone: day.timezone,
    intervalMinutes: day.interval_minutes,
    offThreshold: day.off_threshold,
    symptoms: day.symptoms.map((interval) => ({
      start: toDate(interval.start),
      tremor: interval.tremor,
      tremorLow: interval.tremor_low,
      tremorHigh: interval.tremor_high,
      dyskinesia: interval.dyskinesia,
      provisional: interval.provisional,
    })),
    doses: day.doses.map((dose) => ({
      medicineName: dose.medicine_name,
      scheduledFor: dose.scheduled_for,
      takenAt: toDateOrNull(dose.taken_at),
    })),
    checkIns: day.check_ins.map((checkIn) => ({
      requestedAt: toDate(checkIn.requested_at),
      answeredAt: toDateOrNull(checkIn.answered_at),
    })),
    complete: day.complete,
    windows: day.windows
      ? {
          windowSeconds: day.windows.window_seconds,
          offsets: day.windows.offsets,
          tremor: day.windows.tremor,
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
