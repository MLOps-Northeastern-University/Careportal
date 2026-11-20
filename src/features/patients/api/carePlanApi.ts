import { proposedBackend, unwrap } from '@/api/client';
import type { ProposedSchemas } from '@/api/schemas';
import type { AlertThresholds, CarePlan, CarePlanUpdate } from '../model/carePlan';

/*
 * Care-plan endpoints, proposed to the Backend (openapi/proposed.json). The only
 * code that knows these paths and shapes.
 */

const patientPath = (patientId: string) => ({ path: { patient_id: patientId } });

function toThresholds(t: ProposedSchemas['AlertThresholds']): AlertThresholds {
  return {
    offHoursIncrease: t.off_hours_increase,
    dyskinesiaHours: t.dyskinesia_hours,
    missedDoseShare: t.missed_dose_share,
    lowWearShare: t.low_wear_share,
  };
}

export function toBackendThresholds(t: AlertThresholds): ProposedSchemas['AlertThresholds'] {
  return {
    off_hours_increase: t.offHoursIncrease,
    dyskinesia_hours: t.dyskinesiaHours,
    missed_dose_share: t.missedDoseShare,
    low_wear_share: t.lowWearShare,
  };
}

export function toCarePlan(plan: ProposedSchemas['CarePlan']): CarePlan {
  return {
    watchWrist: plan.watch_wrist,
    alertThresholds: toThresholds(plan.alert_thresholds),
    usesClinicDefaults: plan.uses_clinic_defaults,
    updatedAt: plan.updated_at === null ? null : new Date(plan.updated_at),
    updatedBy: plan.updated_by,
  };
}

/** GET /v1/staff/patients/{id}/care-plan */
export async function getCarePlan(patientId: string, signal?: AbortSignal): Promise<CarePlan> {
  const data = await unwrap(
    proposedBackend.GET('/v1/staff/patients/{patient_id}/care-plan', {
      params: patientPath(patientId),
      signal,
    }),
  );
  return toCarePlan(data);
}

/** PUT /v1/staff/patients/{id}/care-plan */
export async function replaceCarePlan(
  patientId: string,
  update: CarePlanUpdate,
): Promise<CarePlan> {
  const data = await unwrap(
    proposedBackend.PUT('/v1/staff/patients/{patient_id}/care-plan', {
      params: patientPath(patientId),
      body: {
        watch_wrist: update.watchWrist,
        alert_thresholds: toBackendThresholds(update.alertThresholds),
      },
    }),
  );
  return toCarePlan(data);
}

/** POST /v1/staff/patients/{id}/end-monitoring */
export async function endMonitoring(patientId: string, reason: string): Promise<void> {
  await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/end-monitoring', {
      params: patientPath(patientId),
      body: { reason: reason.trim() },
    }),
  );
}
