import { http, HttpResponse } from 'msw/http';
import type { ProposedSchemas } from '@/api/schemas';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import {
  invalidUuid,
  IssueList,
  readJson,
  validationFailed,
  type ValidationIssue,
} from '@/mocks/validation';
import { fakeVisitsDb } from './fakeVisits';

/* The fake visit and note endpoints, as proposed in openapi/proposed.json. */

const NOT_FOUND = 'No patient with this ID.';
const CONCERNS = ['not_asked', 'no_concern', 'concern'] as const;
const REFERRALS = ['physiotherapy', 'occupational_therapy', 'speech_therapy'];
const HOEHN_YAHR = [1, 1.5, 2, 2.5, 3, 4, 5];
const NOTE_KINDS = ['visit', 'phone', 'general'] as const;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type Body = Record<string, unknown>;

/** Checks a VisitInput body like the proposed schema. Date problems go in `extra`. */
function checkVisit(body: Body, check: IssueList, extra: ValidationIssue[]) {
  const invalid = (key: string, msg: string) =>
    extra.push({ type: 'value_error', loc: ['body', key], msg });
  const optionalInt = (key: string, min: number, max: number) => {
    if (body[key] !== null) check.integer(body[key], [key], { min, max });
  };
  const optionalNumber = (key: string, min: number, max: number) => {
    if (body[key] !== null) check.number(body[key], [key], { min, max });
  };
  const isoDate = (key: string) =>
    typeof body[key] === 'string' && !Number.isNaN(Date.parse(body[key] as string));

  if (!isoDate('visited_at')) invalid('visited_at', 'Input should be a valid datetime');
  check.oneOf(body.setting, ['setting'], ['clinic', 'video'] as const);
  check.oneOf(body.medication_state, ['medication_state'], ['on', 'off'] as const);
  if (body.last_dose_at !== null && !isoDate('last_dose_at')) {
    invalid('last_dose_at', 'Input should be a valid datetime');
  }
  optionalInt('updrs_part3_total', 0, 132);
  optionalInt('rest_tremor_score', 0, 4);
  if (body.dyskinesia_during_exam !== null) {
    check.oneOf(body.dyskinesia_during_exam, ['dyskinesia_during_exam'], [
      'none',
      'present',
      'interfered',
    ] as const);
  }
  optionalNumber('off_hours_per_day', 0, 24);
  optionalNumber('dyskinesia_hours_per_day', 0, 24);
  if (body.hoehn_yahr !== null && !HOEHN_YAHR.includes(body.hoehn_yahr as number)) {
    check.oneOf(String(body.hoehn_yahr), ['hoehn_yahr'], [
      '1',
      '1.5',
      '2',
      '2.5',
      '3',
      '4',
      '5',
    ] as const);
  }
  optionalInt('falls_since_last_visit', 0, 99);
  for (const key of ['bp_lying', 'bp_standing']) {
    const bp = body[key];
    if (bp !== null && check.object(bp, [key])) {
      check.integer(bp.systolic, [key, 'systolic'], { min: 50, max: 260 });
      check.integer(bp.diastolic, [key, 'diastolic'], { min: 30, max: 160 });
    }
  }
  if (check.object(body.screening, ['screening'])) {
    const screening = body.screening;
    for (const key of ['mood', 'psychosis', 'impulse_control', 'sleep', 'cognition']) {
      check.oneOf(screening[key], ['screening', key], CONCERNS);
    }
  }
  optionalInt('moca_score', 0, 30);
  if (check.list(body.referrals, ['referrals'], { min: 0, max: 3 })) {
    (body.referrals as unknown[]).forEach((r, i) => check.oneOf(r, ['referrals', i], REFERRALS));
  }
  if (typeof body.plan !== 'string' || body.plan.length > 2000) {
    check.string(body.plan, ['plan'], { min: 0, max: 2000 });
  }
  if (
    body.next_visit_on !== null &&
    !(typeof body.next_visit_on === 'string' && DATE_PATTERN.test(body.next_visit_on))
  ) {
    invalid('next_visit_on', 'Input should be a valid date');
  }
}

const listVisits = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    const body: ProposedSchemas['VisitList'] = {
      visits: [...fakeVisitsDb.visits(params.patientId)],
    };
    return HttpResponse.json(body);
  },
);

const recordVisit = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    if (staff.role !== 'doctor') return apiError(403, 'Only doctors can record clinical ratings.');
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    const extra: ValidationIssue[] = [];
    if (check.object(body, [])) checkVisit(body, check, extra);
    const issues = [...check.issues, ...extra];
    if (issues.length > 0) return validationFailed(issues);
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);

    const visit: ProposedSchemas['Visit'] = {
      ...(body as ProposedSchemas['VisitInput']),
      id: crypto.randomUUID(),
      clinician_name: staff.displayName,
      recorded_at: new Date().toISOString(),
    };
    fakeVisitsDb.addVisit(params.patientId, visit);
    fakeAudit.record(staff, 'visit.recorded', { patientId: params.patientId });
    return HttpResponse.json(visit, { status: 201 });
  },
);

const listNotes = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/notes'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    // Signed notes, and the signed-in clinician's own drafts.
    const notes = fakeVisitsDb
      .notes(params.patientId)
      .filter((n) => n.signed_at !== null || n.author_uid === staff.uid);
    const body: ProposedSchemas['NoteList'] = { notes };
    return HttpResponse.json(body);
  },
);

const createNote = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/notes'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = (await readJson(request)) as Body | undefined;
    const check = new IssueList();
    check.oneOf(body?.kind, ['kind'], NOTE_KINDS);
    check.string(body?.body, ['body'], { min: 1, max: 5000 });
    if (typeof body?.sign !== 'boolean') {
      return validationFailed([
        { type: 'bool_type', loc: ['body', 'sign'], msg: 'Input should be a valid boolean' },
      ]);
    }
    if (check.issues.length > 0) return validationFailed(check.issues);
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);

    const input = body as ProposedSchemas['NoteInput'];
    const now = new Date().toISOString();
    const note: ProposedSchemas['Note'] = {
      id: crypto.randomUUID(),
      kind: input.kind,
      body: input.body,
      author_uid: staff.uid,
      author_name: staff.displayName,
      author_role: staff.role === 'doctor' ? 'doctor' : 'nurse',
      created_at: now,
      updated_at: now,
      signed_at: input.sign ? now : null,
      addenda: [],
    };
    fakeVisitsDb.putNote(params.patientId, note);
    if (input.sign) fakeAudit.record(staff, 'note.signed', { patientId: params.patientId });
    return HttpResponse.json(note, { status: 201 });
  },
);

/** The note, or the Backend's refusal: 404, someone else's draft, or a signed note. */
function editableNote(patientId: string, noteId: string, uid: string) {
  const note = fakeVisitsDb.note(patientId, noteId);
  if (!note) return apiError(404, 'No such note.');
  if (note.signed_at !== null)
    return apiError(409, 'This note is signed. Add an addendum instead.');
  if (note.author_uid !== uid) return apiError(403, 'Only the author can change a draft.');
  return note;
}

const updateNote = http.patch<{ patientId: string; noteId: string }>(
  apiUrl('/v1/staff/patients/:patientId/notes/:noteId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.noteId, 'note_id');
    if (badId) return badId;

    const body = (await readJson(request)) as Body | undefined;
    const check = new IssueList();
    if (body?.body !== undefined) check.string(body.body, ['body'], { min: 1, max: 5000 });
    if (body?.sign !== undefined && body.sign !== true) {
      return validationFailed([
        { type: 'literal_error', loc: ['body', 'sign'], msg: 'Input should be True' },
      ]);
    }
    if (check.issues.length > 0) return validationFailed(check.issues);

    const note = editableNote(params.patientId, params.noteId, staff.uid);
    if (note instanceof Response) return note;
    const now = new Date().toISOString();
    const saved: ProposedSchemas['Note'] = {
      ...note,
      body: typeof body?.body === 'string' ? body.body : note.body,
      updated_at: now,
      signed_at: body?.sign === true ? now : null,
    };
    fakeVisitsDb.putNote(params.patientId, saved);
    if (body?.sign === true)
      fakeAudit.record(staff, 'note.signed', { patientId: params.patientId });
    return HttpResponse.json(saved);
  },
);

const deleteNote = http.delete<{ patientId: string; noteId: string }>(
  apiUrl('/v1/staff/patients/:patientId/notes/:noteId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.noteId, 'note_id');
    if (badId) return badId;
    const note = fakeVisitsDb.note(params.patientId, params.noteId);
    if (!note) return apiError(404, 'No such note.');
    if (note.signed_at !== null) return apiError(409, 'Signed notes are kept.');
    if (note.author_uid !== staff.uid) return apiError(403, 'Only the author can delete a draft.');
    fakeVisitsDb.removeNote(params.patientId, params.noteId);
    return new HttpResponse(null, { status: 204 });
  },
);

const addAddendum = http.post<{ patientId: string; noteId: string }>(
  apiUrl('/v1/staff/patients/:patientId/notes/:noteId/addenda'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.noteId, 'note_id');
    if (badId) return badId;

    const body = (await readJson(request)) as Body | undefined;
    const check = new IssueList();
    check.string(body?.body, ['body'], { min: 1, max: 2000 });
    if (check.issues.length > 0) return validationFailed(check.issues);

    const note = fakeVisitsDb.note(params.patientId, params.noteId);
    if (!note) return apiError(404, 'No such note.');
    if (note.signed_at === null) return apiError(409, 'Drafts are edited, not added to.');
    const saved: ProposedSchemas['Note'] = {
      ...note,
      addenda: [
        ...note.addenda,
        {
          id: crypto.randomUUID(),
          body: String(body?.body),
          author_name: staff.displayName,
          created_at: new Date().toISOString(),
        },
      ],
    };
    fakeVisitsDb.putNote(params.patientId, saved);
    fakeAudit.record(staff, 'note.addendum', { patientId: params.patientId });
    return HttpResponse.json(saved, { status: 201 });
  },
);

export const visitHandlers = [
  listVisits,
  recordVisit,
  listNotes,
  createNote,
  updateNote,
  deleteNote,
  addAddendum,
];
export const resetVisitData = () => fakeVisitsDb.reset();
