import { http, HttpResponse } from 'msw/http';
import type { components } from '@/api/generated/proposed';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakePatientsDb } from './fakeDb';

/*
 * The fake follow-up endpoints, as proposed in openapi/proposed.json (PROPOSED.md
 * items 10 to 12): alerts, answering patients' requests, and a new enrollment code.
 * No screen uses them yet; they're here so the fake API matches the contract.
 */

type Schemas = components['schemas'];
type Alert = Schemas['Alert'];
type StaffRequest = Schemas['StaffRequest'];

const NOT_FOUND = 'No patient with this ID.';
const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const HOUR_MS = 60 * 60 * 1000;
const REQUEST_ID = /^req_[0-9]+$/;
const ANSWERS = ['scheduled', 'called_back', 'closed'] as const;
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

function seedRequests(now: Date): Map<string, StaffRequest[]> {
  return new Map([
    [
      MARIA,
      [
        {
          request_id: 'req_1',
          type: 'appointment',
          reason: 'My afternoon doses wear off sooner than they used to.',
          preferred_times: ['Weekday mornings'],
          status: 'open',
          note: null,
          appointment: null,
          created_at: new Date(now.getTime() - 26 * HOUR_MS).toISOString(),
          updated_at: null,
        },
      ],
    ],
  ]);
}

let alerts = seedAlerts(new Date());
let requests = seedRequests(new Date());
let nextAppointment = 1;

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

const listRequests = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/requests'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);

    const list: Schemas['StaffRequestList'] = {
      requests: [...(requests.get(params.patientId) ?? [])].sort(byOpenThenNewest),
    };
    return HttpResponse.json(list);
  },
);

const answerRequest = http.post<{ patientId: string; requestId: string }>(
  apiUrl('/v1/staff/patients/:patientId/requests/:requestId/answer'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = (await readJson(request)) as Record<string, unknown> | undefined;
    const check = new IssueList();
    check.oneOf(body?.status, ['status'], ANSWERS);
    if (body?.note !== undefined) check.string(body.note, ['note'], { min: 1, max: 500 });
    if (body?.location !== undefined)
      check.string(body.location, ['location'], { min: 1, max: 200 });
    const start = body?.appointment_start;
    if (start !== undefined && (typeof start !== 'string' || Number.isNaN(Date.parse(start)))) {
      check.issues.push({
        loc: ['body', 'appointment_start'],
        msg: 'Input should be a valid datetime',
        type: 'datetime_from_date_parsing',
      });
    }
    if (check.issues.length > 0) return validationFailed(check.issues);
    if (body?.status === 'scheduled' && start === undefined) {
      return validationFailed([
        { loc: ['body', 'appointment_start'], msg: 'Field required', type: 'missing' },
      ]);
    }

    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    const own = requests.get(params.patientId) ?? [];
    const found = REQUEST_ID.test(params.requestId)
      ? own.find((candidate) => candidate.request_id === params.requestId)
      : undefined;
    if (!found) return apiError(404, 'No such request for this patient.');
    if (found.status === 'closed') return apiError(409, 'The request is already closed.');

    const answered: StaffRequest = {
      ...found,
      status: body?.status as StaffRequest['status'],
      note: typeof body?.note === 'string' ? body.note : null,
      appointment:
        body?.status === 'scheduled' && typeof start === 'string'
          ? {
              appointment_id: `apt_${nextAppointment++}`,
              start: new Date(start).toISOString(),
              location: typeof body.location === 'string' ? body.location : null,
            }
          : found.appointment,
      updated_at: new Date().toISOString(),
    };
    requests.set(
      params.patientId,
      own.map((candidate) => (candidate.request_id === found.request_id ? answered : candidate)),
    );
    fakeAudit.record(staff, 'request.answered', { patientId: params.patientId });
    return HttpResponse.json(answered);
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

export const followUpHandlers = [
  listAlerts,
  reviewAlert,
  listRequests,
  answerRequest,
  newEnrollmentCode,
];

/** Back to the seed alerts and requests. */
export function resetFollowUpData() {
  const now = new Date();
  alerts = seedAlerts(now);
  requests = seedRequests(now);
  nextAppointment = 1;
}
