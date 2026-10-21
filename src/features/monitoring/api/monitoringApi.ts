import { proposedBackend, unwrap } from '@/api/client';
import type {
  DoseResponse,
  MonitoringDay,
  MonitoringSummary,
  MonitoringTrend,
} from '../model/monitoring';
import { toDoseResponse, toMonitoringDay, toMonitoringSummary, toMonitoringTrend } from './mappers';

/*
 * The monitoring endpoints. The only code that knows these paths. They're
 * proposed to the Backend (openapi/proposed.json); when it builds them, switch
 * `proposedBackend` to `backend` here and nowhere else.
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
    proposedBackend.GET('/v1/staff/patients/{patient_id}/monitoring/summary', {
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
    proposedBackend.GET('/v1/staff/patients/{patient_id}/monitoring/days/{day}', {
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
    proposedBackend.GET('/v1/staff/patients/{patient_id}/monitoring/trend', {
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
    proposedBackend.GET('/v1/staff/patients/{patient_id}/monitoring/dose-response', {
      params: { ...patientPath(patientId), query: { days } },
      signal,
    }),
  );
  return toDoseResponse(data);
}
