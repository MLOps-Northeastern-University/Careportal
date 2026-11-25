import { http, HttpResponse } from 'msw/http';
import type { components } from '@/api/generated/proposed';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakePatientsDb } from './fakeDb';

/*
 * The fake follow-up endpoints, as proposed in openapi/proposed.json (PROPOSED.md
 * items 10 and 12): alerts and a new enrollment code. No screen uses them yet; they're
 * here so the fake API matches the contract. Answering patients' requests is the
 * Backend's now: see src/features/appointments/mocks.
 */

type Schemas = components['schemas'];
type Alert = Schemas['Alert'];

const NOT_FOUND = 'No patient with this ID.';
const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const HOUR_MS = 60 * 60 * 1000;
const ALERT_STATUSES = ['open', 'reviewed'] as const;

function seedAlerts(now: Date): Alert[] {
  return [
    {
      id: 'a1e2b3c4-0000-4000-8000-000000000001',
      patient_id: MARIA,
      patient_name: 'Maria Alvarez',
      kind: 'safety_rule',
      rule_id: 'FALL_REPORTED',
      reason: 'Reported a fall in this morning’s check-in.',
      created_at: new Date(now.getTime() - 3 * HOUR_MS).toISOString(),
      status: 'open',
      reviewed_by_name: null,
      reviewed_at: null,
      review_note: null,
    },
  ];
}

let alerts = seedAlerts(new Date());

const byOpenThenNewest = <T extends { status: string; created_at: string }>(a: T, b: T) =>
  Number(a.status !== 'open') - Number(b.status !== 'open') ||
  b.created_at.localeCompare(a.created_at);

const listAlerts = http.get(apiUrl('/v1/staff/alerts'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;

  const query = new URL(request.url).searchParams;
  const check = new IssueList();
  const status = query.get('status');
  if (status !== null) check.oneOf(status, ['query', 'status'], ALERT_STATUSES);
  const limit = query.has('limit') ? Number(query.get('limit')) : 50;
  check.integer(limit, ['query', 'limit'], { min: 1, max: 100 });
  if (check.issues.length > 0) return validationFailed(check.issues);
  const patientId = query.get('patient_id');
  if (patientId !== null) {
    const badId = invalidUuid(patientId, 'patient_id');
    if (badId) return badId;
  }

  const shown = alerts
    .filter(
      (alert) =>
        (status === null || alert.status === status) &&
        (patientId === null || alert.patient_id === patientId),
    )
    .sort(byOpenThenNewest)
    .slice(0, limit);
  const list: Schemas['AlertList'] = {
    alerts: shown,
    open_count: alerts.filter((alert) => alert.status === 'open').length,
  };
  return HttpResponse.json(list);
});

const reviewAlert = http.post<{ alertId: string }>(
  apiUrl('/v1/staff/alerts/:alertId/review'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.alertId, 'alert_id');
    if (badId) return badId;

    const body = (await readJson(request)) as { note?: unknown } | undefined;
    const check = new IssueList();
    if (body?.note !== undefined) check.string(body.note, ['note'], { min: 1, max: 500 });
    if (check.issues.length > 0) return validationFailed(check.issues);

    const alert = alerts.find((candidate) => candidate.id === params.alertId);
    if (!alert) return apiError(404, 'No such alert.');
    if (alert.status === 'reviewed') return apiError(409, 'Already reviewed.');

    const reviewed: Alert = {
      ...alert,
      status: 'reviewed',
      reviewed_by_name: staff.displayName,
      reviewed_at: new Date().toISOString(),
      review_note: typeof body?.note === 'string' ? body.note : null,
    };
    alerts = alerts.map((candidate) => (candidate.id === alert.id ? reviewed : candidate));
    // Not the note, which may be clinical
    fakeAudit.record(staff, 'alert.reviewed', { patientId: alert.patient_id });
    return HttpResponse.json(reviewed);
  },
);

const newEnrollmentCode = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/enrollment-code'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    if (patient.status !== 'pending') {
      return apiError(409, 'Only a patient waiting to enroll can get a new code.');
    }

    const { code, expiresAt } = fakePatientsDb.reissueCode(patient.id);
    const created: Schemas['NewEnrollmentCode'] = {
      one_time_code: code,
      code_expires_at: expiresAt,
    };
    // Never the code itself
    fakeAudit.record(staff, 'enrollment.code_reissued', { patientId: patient.id });
    return HttpResponse.json(created, { status: 201 });
  },
);

export const followUpHandlers = [listAlerts, reviewAlert, newEnrollmentCode];

/** Back to the seed alerts. */
export function resetFollowUpData() {
  const now = new Date();
  alerts = seedAlerts(now);
}
