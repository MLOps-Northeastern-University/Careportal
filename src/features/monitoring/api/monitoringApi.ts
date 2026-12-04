import { backend, proposedBackend, unwrap } from '@/api/client';
import type {
  DoseResponse,
  MonitoringDay,
  MonitoringSummary,
  MonitoringTrend,
  RawMovement,
} from '../model/monitoring';
import {
  toDoseResponse,
  toMonitoringDay,
  toMonitoringSummary,
  toMonitoringTrend,
  toRawMovement,
} from './mappers';

/*
 * The monitoring endpoints (openapi/backend.json). The only code that knows
 * these paths.
 */

/** How many days of history the trend and dose response cover by default. */
export const TREND_DAYS = 30;
export const DOSE_RESPONSE_DAYS = 14;

const patientPath = (patientId: string) => ({ path: { patient_id: patientId } });

/** GET /v1/staff/patients/{id}/monitoring/summary */
export async function getMonitoringSummary(
  patientId: string,
  signal?: AbortSignal,
): Promise<MonitoringSummary> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/monitoring/summary', {
      params: patientPath(patientId),
      signal,
    }),
  );
  return toMonitoringSummary(data);
}

/** GET /v1/staff/patients/{id}/monitoring/days/{day}, where day is "YYYY-MM-DD". */
export async function getMonitoringDay(
  patientId: string,
  day: string,
  signal?: AbortSignal,
): Promise<MonitoringDay> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/monitoring/days/{day}', {
      params: { path: { patient_id: patientId, day } },
      signal,
    }),
  );
  return toMonitoringDay(data);
}

/** GET /v1/staff/patients/{id}/monitoring/trend */
export async function getMonitoringTrend(
  patientId: string,
  days = TREND_DAYS,
  signal?: AbortSignal,
): Promise<MonitoringTrend> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/monitoring/trend', {
      params: { ...patientPath(patientId), query: { days } },
      signal,
    }),
  );
  return toMonitoringTrend(data);
}

/** GET /v1/staff/patients/{id}/monitoring/dose-response */
export async function getDoseResponse(
  patientId: string,
  days = DOSE_RESPONSE_DAYS,
  signal?: AbortSignal,
): Promise<DoseResponse> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/monitoring/dose-response', {
      params: { ...patientPath(patientId), query: { days } },
      signal,
    }),
  );
  return toDoseResponse(data);
}

/** The window the raw view shows by default, in minutes. */
export const RAW_MINUTES = 30;

/** GET /v1/staff/patients/{id}/monitoring/raw: the newest raw samples, for watching data arrive. */
export async function getRawMovement(
  patientId: string,
  minutes = RAW_MINUTES,
  signal?: AbortSignal,
): Promise<RawMovement> {
  const data = await unwrap(
    proposedBackend.GET('/v1/staff/patients/{patient_id}/monitoring/raw', {
      params: { ...patientPath(patientId), query: { minutes } },
      signal,
    }),
  );
  return toRawMovement(data);
}
