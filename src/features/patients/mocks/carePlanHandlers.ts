import { http, HttpResponse } from 'msw/http';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakeCarePlans } from './fakeCarePlans';
import { fakePatientsDb } from './fakeDb';
import type { FakePatient } from './fixtures';

/*
 * The fake care-plan endpoints, as in openapi/backend.json: correcting
 * a patient's details, the watch wrist and alert thresholds, and ending early.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_FOUND = 'No patient with this ID.';
const PHONE_PATTERN = /^[0-9+\-() ]+$/;
const THRESHOLD_RANGES = {
  off_hours_increase: { min: 0.25, max: 6 },
  dyskinesia_hours: { min: 0.25, max: 12 },
  missed_dose_share: { min: 0.05, max: 1 },
  low_wear_share: { min: 0.1, max: 1 },
} as const;

/** Days of monitoring so far, counting today: monitoring can't be shortened below this. */
function daysMonitored(patient: FakePatient, now: Date): number {
  if (!patient.enrolled_at) return 0;
  return Math.floor((now.getTime() - new Date(patient.enrolled_at).getTime()) / DAY_MS) + 1;
}

const updatePatient = http.patch<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    if (!check.object(body, []) || Object.keys(body).length === 0) {
      return validationFailed([
        {
          type: 'too_short',
          loc: ['body'],
          msg: 'Dictionary should have at least 1 item after validation, not 0',
        },
      ]);
    }
    if ('full_name' in body) check.string(body.full_name, ['full_name'], { min: 1, max: 200 });
    if ('phone' in body) {
      check.string(body.phone, ['phone'], { min: 7, max: 30, pattern: PHONE_PATTERN });
    }
    if ('monitoring_days' in body)
      check.integer(body.monitoring_days, ['monitoring_days'], { min: 1, max: 90 });
    // Parkinson's: null clears them, back to not known
    if ('affected_side' in body && body.affected_side !== null) {
      check.oneOf(body.affected_side, ['affected_side'], ['left', 'right'] as const);
    }
    if ('dbs' in body && body.dbs !== null && typeof body.dbs !== 'boolean') {
      check.oneOf(body.dbs, ['dbs'], ['true', 'false'] as const);
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    if ('monitoring_days' in body) {
      if (patient.status === 'ended') {
        return apiError(409, 'Monitoring has ended, so its length can no longer change.');
      }
      const done = daysMonitored(patient, new Date());
      if ((body.monitoring_days as number) < done) {
        return validationFailed([
          {
            type: 'value_error',
            loc: ['body', 'monitoring_days'],
            msg: `Value error, monitoring can't be shorter than the ${done} days already monitored`,
          },
        ]);
      }
    }

    fakePatientsDb.update(patient.id, body as Parameters<typeof fakePatientsDb.update>[1]);
    // Which fields, not their values: the audit log holds no personal details.
    fakeAudit.record(staff, 'patient.updated', {
      patientId: patient.id,
      detail: Object.keys(body).join(', '),
    });
    return new HttpResponse(null, { status: 204 });
  },
);

const getCarePlan = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/care-plan'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    return HttpResponse.json(fakeCarePlans.get(params.patientId));
  },
);

const replaceCarePlan = http.put<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/care-plan'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    if (check.object(body, [])) {
      check.oneOf(body.watch_wrist, ['watch_wrist'], ['left', 'right'] as const);
      if (check.object(body.alert_thresholds, ['alert_thresholds'])) {
        const thresholds = body.alert_thresholds;
        for (const [key, range] of Object.entries(THRESHOLD_RANGES)) {
          check.number(thresholds[key], ['alert_thresholds', key], range);
        }
      }
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    const update = body as Parameters<typeof fakeCarePlans.replace>[1];
    fakeAudit.record(staff, 'care_plan.replaced', { patientId: params.patientId });
    return HttpResponse.json(fakeCarePlans.replace(params.patientId, update, staff.displayName));
  },
);

const endMonitoring = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/end-monitoring'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = (await readJson(request)) as { reason?: unknown } | undefined;
    const check = new IssueList();
    check.string(body?.reason, ['reason'], { min: 1, max: 500 });
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    if (patient.status !== 'active') return apiError(409, 'Only active monitoring can be ended.');

    fakePatientsDb.endMonitoring(patient.id);
    // The reason stays with the patient's record; it may be clinical, so not in the log.
    fakeAudit.record(staff, 'monitoring.ended', { patientId: patient.id });
    return new HttpResponse(null, { status: 204 });
  },
);

export const carePlanHandlers = [updatePatient, getCarePlan, replaceCarePlan, endMonitoring];
