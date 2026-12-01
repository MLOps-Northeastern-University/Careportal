import { http, HttpResponse } from 'msw/http';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakeCarePlans } from './fakeCarePlans';
import { fakePatientsDb } from './fakeDb';

/*
 * The fake care-plan endpoints, as in openapi/backend.json: the watch
 * wrist and alert thresholds, Live mode, and ending early. Correcting a patient's details is
 * the Backend's own now (PATCH, in ./handlers.ts).
 */

const NOT_FOUND = 'No patient with this ID.';
const THRESHOLD_RANGES = {
  off_hours_increase: { min: 0.25, max: 6 },
  dyskinesia_hours: { min: 0.25, max: 12 },
  missed_dose_share: { min: 0.05, max: 1 },
  low_wear_share: { min: 0.1, max: 1 },
} as const;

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

const setLiveMode = http.put<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/live'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = (await readJson(request)) as { on?: unknown } | undefined;
    const check = new IssueList();
    const on = check.boolean(body?.on, ['on']) ? body?.on === true : null;
    if (on === null || check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    fakeAudit.record(staff, 'care_plan.replaced', { patientId: patient.id });
    return HttpResponse.json(fakeCarePlans.setLive(patient.id, on));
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

export const carePlanHandlers = [getCarePlan, replaceCarePlan, setLiveMode, endMonitoring];
