import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { requireClinician, requireDoctor } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import type { CreatePatientBody } from '../api/mappers';
import { carePlanHandlers } from './carePlanHandlers';
import { fakeCarePlans } from './fakeCarePlans';
import { fakePatientsDb, toDetail, toSummaryRow } from './fakeDb';
import type { FakePatient } from './fixtures';
import { followUpHandlers, resetFollowUpData } from './followUpHandlers';

/*
 * The fake Backend's staff patient endpoints, behaving like app/routers/staff_portal.py
 * on the Backend (Dhruv's branch, 903c500; PATCH from Sam's, as proposed by the portal):
 * same paths, validation, errors and order.
 */

type BackendCondition = BackendSchemas['CreatePatientRequest']['conditions'][number];
type BackendSex = BackendSchemas['CreatePatientRequest']['sex'];

// Records, so the compiler flags a condition or sex the Backend adds or removes.
const CONDITIONS = Object.keys({
  heart_failure: true,
  type_2_diabetes: true,
  hypertension: true,
  parkinsons: true,
} satisfies Record<BackendCondition, true>) as BackendCondition[];
const SEXES = Object.keys({ female: true, male: true, other: true } satisfies Record<
  BackendSex,
  true
>) as BackendSex[];
const STATUSES = ['pending', 'active', 'ended'] as const;
const SIDES = ['left', 'right'] as const;
const UPDATABLE = ['full_name', 'phone', 'monitoring_days', 'affected_side', 'dbs'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const PHONE_PATTERN = /^[0-9+\-() ]+$/;
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const NOT_FOUND = 'No patient with this ID.';

function queryIssue(name: string, msg: string) {
  return validationFailed([{ type: 'value_error', loc: ['query', name], msg }]);
}

/** Parkinson's fields, on create and update: each null (not known) or a value. */
function checkParkinsons(body: Record<string, unknown>, check: IssueList) {
  if (body.affected_side != null) check.oneOf(body.affected_side, ['affected_side'], SIDES);
  if (body.dbs != null) check.boolean(body.dbs, ['dbs']);
}

/** Day of monitoring today, counting enrollment day as day 1. 0 before enrolling. */
function monitoringDayToday(patient: FakePatient, now: Date): number {
  if (!patient.enrolled_at) return 0;
  return Math.floor((now.getTime() - new Date(patient.enrolled_at).getTime()) / DAY_MS) + 1;
}

/** FastAPI's bool query parameters: true/false, 1/0, yes/no, on/off. */
function boolParam(params: URLSearchParams, name: string): boolean | null {
  const raw = params.get(name);
  if (raw === null) return false;
  const value = raw.toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(value)) return true;
  if (['false', '0', 'no', 'off'].includes(value)) return false;
  return null;
}

function intParam(params: URLSearchParams, name: string, fallback: number): number | null {
  const raw = params.get(name);
  if (raw === null) return fallback;
  return /^-?\d+$/.test(raw) ? Number(raw) : null;
}

/**
 * GET /v1/staff/patients: status filter, case-insensitive name search, newest first.
 * Archived patients only with archived=true, and then only them.
 */
const listPatients = http.get(apiUrl('/v1/staff/patients'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const params = new URL(request.url).searchParams;

  const status = params.get('status');
  if (status !== null && !(STATUSES as readonly string[]).includes(status)) {
    return queryIssue('status', "Input should be 'pending', 'active' or 'ended'");
  }
  const search = params.get('search');
  if (search !== null && search.length > 100) {
    return queryIssue('search', 'String should have at most 100 characters');
  }
  const limit = intParam(params, 'limit', 50);
  if (limit === null || limit < 1 || limit > 100) {
    return queryIssue('limit', 'Input should be between 1 and 100');
  }
  const offset = intParam(params, 'offset', 0);
  if (offset === null || offset < 0) {
    return queryIssue('offset', 'Input should be greater than or equal to 0');
  }
  const archived = boolParam(params, 'archived');
  if (archived === null) {
    return queryIssue('archived', 'Input should be a valid boolean, unable to interpret input');
  }

  const term = search?.trim().toLowerCase();
  const matching = fakePatientsDb
    .all()
    .filter((p) => Boolean(p.archived_at) === archived)
    .filter((p) => status === null || p.status === status)
    .filter((p) => !term || p.full_name.toLowerCase().includes(term))
    .toSorted((a, b) => b.created_at.localeCompare(a.created_at));

  const now = new Date();
  return HttpResponse.json({
    total: matching.length,
    patients: matching.slice(offset, offset + limit).map((p) => toSummaryRow(p, now)),
  });
});

/** GET /v1/staff/patients/{id}: one patient with their current medicines, by name. */
const getPatient = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    fakeAudit.record(staff, 'patient.viewed', { patientId: patient.id });
    return HttpResponse.json(toDetail(patient));
  },
);

/** POST /v1/staff/patients: register a patient and return their one-time code. */
const registerPatient = http.post(apiUrl('/v1/staff/patients'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const body = await readJson(request);
  const check = new IssueList();
  if (!check.object(body, [])) return validationFailed(check.issues);

  check.string(body.full_name, ['full_name'], { min: 1, max: 200 });
  check.string(body.phone, ['phone'], { min: 7, max: 30, pattern: PHONE_PATTERN });
  check.integer(body.age, ['age'], { min: 0, max: 120 });
  check.oneOf(body.sex, ['sex'], SEXES);
  if (check.list(body.conditions, ['conditions'], { min: 1, max: 3 })) {
    body.conditions.forEach((condition, i) =>
      check.oneOf(condition, ['conditions', i], CONDITIONS),
    );
  }
  const monitoringDays = body.monitoring_days ?? 30;
  check.integer(monitoringDays, ['monitoring_days'], { min: 1, max: 90 });
  checkParkinsons(body, check);
  if (check.issues.length > 0) return validationFailed(check.issues);

  if (body.affected_side != null) check.oneOf(body.affected_side, ['affected_side'], SIDES);
  if (body.dbs != null && typeof body.dbs !== 'boolean') {
    return validationFailed([
      { type: 'bool_type', loc: ['body', 'dbs'], msg: 'Input should be a valid boolean' },
    ]);
  }
  if (check.issues.length > 0) return validationFailed(check.issues);

  // Checked field by field above
  const input = body as unknown as CreatePatientBody;
  const { patient, code } = fakePatientsDb.register(
    {
      ...input,
      // Like the Backend's remove_repeats: same order, no duplicates.
      conditions: [...new Set(input.conditions)],
      monitoring_days: monitoringDays as number,
    },
    staff.uid,
  );

  const created: BackendSchemas['CreatePatientResponse'] = {
    patient_id: patient.id,
    one_time_code: code,
    code_expires_at: patient.code_expires_at ?? new Date().toISOString(),
    conditions: patient.conditions,
    monitoring_days: patient.monitoring_days,
  };
  fakeAudit.record(staff, 'patient.registered', { patientId: patient.id });
  return HttpResponse.json(created, { status: 201 });
});

/**
 * PATCH /v1/staff/patients/{id}: change only the fields sent and return the patient.
 * A field it doesn't know is a 422, as is emptying the name or phone.
 */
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
    if (!check.object(body, [])) return validationFailed(check.issues);
    check.onlyKnown(body, UPDATABLE);
    if ('full_name' in body) check.string(body.full_name, ['full_name'], { min: 1, max: 200 });
    if ('phone' in body) {
      check.string(body.phone, ['phone'], { min: 7, max: 30, pattern: PHONE_PATTERN });
    }
    if ('monitoring_days' in body) {
      check.integer(body.monitoring_days, ['monitoring_days'], { min: 1, max: 90 });
    }
    checkParkinsons(body, check);
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    if ('monitoring_days' in body) {
      if (patient.status === 'ended') {
        return apiError(409, 'Monitoring has ended, so its length is fixed.');
      }
      const today = monitoringDayToday(patient, new Date());
      if ((body.monitoring_days as number) < today) {
        return apiError(
          422,
          `They're on day ${today} already, so monitoring can't be shorter than ${today} days.`,
        );
      }
    }

    fakePatientsDb.update(patient.id, body as BackendSchemas['PatientUpdate']);
    // Which fields, not their values: the audit log holds no personal details.
    fakeAudit.record(staff, 'patient.updated', {
      patientId: patient.id,
      detail: Object.keys(body).join(', '),
    });
    return HttpResponse.json(toDetail(fakePatientsDb.find(patient.id)!));
  },
);

/** PUT /v1/staff/patients/{id}/prescription: replace the medicines, return the new list. */
const replacePrescription = http.put<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/prescription'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    if (!check.object(body, [])) return validationFailed(check.issues);
    if (check.list(body.medicines, ['medicines'], { min: 0, max: 20 })) {
      body.medicines.forEach((medicine, i) => {
        if (!check.object(medicine, ['medicines', i])) return;
        check.string(medicine.name, ['medicines', i, 'name'], { min: 1, max: 200 });
        check.string(medicine.dose, ['medicines', i, 'dose'], { min: 1, max: 100 });
        if (check.list(medicine.times, ['medicines', i, 'times'], { min: 1, max: 12 })) {
          medicine.times.forEach((time, t) =>
            check.string(time, ['medicines', i, 'times', t], {
              min: 1,
              max: 5,
              pattern: TIME_PATTERN,
            }),
          );
        }
      });
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    // The Backend checks the patient exists after validating the body.
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);

    const { medicines } = body as BackendSchemas['PrescriptionUpdate'];
    fakeAudit.record(staff, 'prescription.replaced', {
      patientId: params.patientId,
      detail: medicines.length === 1 ? '1 medicine' : `${medicines.length} medicines`,
    });
    return HttpResponse.json(
      fakePatientsDb.replacePrescription(
        params.patientId,
        // Like the Backend's sort_times: earliest first, no repeats.
        medicines.map((medicine) => ({ ...medicine, times: [...new Set(medicine.times)].sort() })),
      ),
    );
  },
);

/** The patient, or the error to send: 422 for a bad id, 404 for an unknown one. */
function findPatient(patientId: string): FakePatient | Response {
  const badId = invalidUuid(patientId, 'patient_id');
  if (badId) return badId;
  return fakePatientsDb.find(patientId) ?? apiError(404, NOT_FOUND);
}

/** POST /v1/staff/patients/{id}/archive: not while monitoring is active, nor twice. */
const archivePatient = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/archive'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;
    if (patient.archived_at) return apiError(409, 'This patient is already archived.');
    if (patient.status === 'active') {
      return apiError(409, 'End monitoring before archiving this patient.');
    }

    fakePatientsDb.archive(patient.id);
    fakeAudit.record(staff, 'patient.archived', { patientId: patient.id });
    return HttpResponse.json(toDetail(fakePatientsDb.find(patient.id)!));
  },
);

/** POST /v1/staff/patients/{id}/restore: back in the lists. */
const restorePatient = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/restore'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;
    if (!patient.archived_at) return apiError(409, "This patient isn't archived.");

    fakePatientsDb.restore(patient.id);
    fakeAudit.record(staff, 'patient.restored', { patientId: patient.id });
    return HttpResponse.json(toDetail(fakePatientsDb.find(patient.id)!));
  },
);

/**
 * POST /v1/staff/patients/{id}/delete: doctors only, an archived patient only, with
 * their full name typed to confirm (case and spaces at either end don't matter).
 */
const deletePatient = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/delete'),
  async ({ params, request }) => {
    await fakeLatency();
    const doctor = requireDoctor(request);
    if (doctor instanceof Response) return doctor;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    const body = await readJson(request);
    const check = new IssueList();
    if (check.object(body, [])) {
      check.string(body.confirm_name, ['confirm_name'], { min: 1, max: 200 });
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    if (!patient.archived_at) return apiError(409, 'Archive this patient before deleting them.');
    const typed = (body as BackendSchemas['DeletePatient']).confirm_name;
    if (typed.trim().toLowerCase() !== patient.full_name.trim().toLowerCase()) {
      return apiError(422, "The name doesn't match this patient's.");
    }

    fakePatientsDb.remove(patient.id);
    fakeAudit.record(doctor, 'patient.deleted', { patientId: patient.id });
    return new HttpResponse(null, { status: 204 });
  },
);

export const patientHandlers = [
  listPatients,
  getPatient,
  registerPatient,
  updatePatient,
  replacePrescription,
  archivePatient,
  restorePatient,
  deletePatient,
  ...carePlanHandlers,
  ...followUpHandlers,
];

/** Puts the fake patients and their care plans back as seeded. Tests call this after each test. */
export const resetPatientData = () => {
  fakePatientsDb.reset();
  fakeCarePlans.reset();
  resetFollowUpData();
};
