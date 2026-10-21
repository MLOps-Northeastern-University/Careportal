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
const NOTE_KINDS = ['phone', 'general'] as const;
// Only a doctor enters these: the motor exam, the plan and referrals.
const DOCTOR_ONLY = [
  'updrs_part3_total',
  'rest_tremor_score',
  'dyskinesia_during_exam',
  'hoehn_yahr',
  'plan',
  'referrals',
];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

type Body = Record<string, unknown>;

/**
 * Checks a visit body like the proposed schema: all of VisitInput, or with
 * `partial`, just the fields sent (VisitChanges, where ON or OFF can be null).
 * Date problems go in `extra`.
 */
function checkVisit(body: Body, check: IssueList, extra: ValidationIssue[], partial = false) {
  const has = (key: string) => !partial || key in body;
  const invalid = (key: string, msg: string) =>
    extra.push({ type: 'value_error', loc: ['body', key], msg });
  const optionalInt = (key: string, min: number, max: number) => {
    if (has(key) && body[key] !== null) check.integer(body[key], [key], { min, max });
  };
  const optionalNumber = (key: string, min: number, max: number) => {
    if (has(key) && body[key] !== null) check.number(body[key], [key], { min, max });
  };
  const isoDate = (key: string) =>
    typeof body[key] === 'string' && !Number.isNaN(Date.parse(body[key] as string));

  if (has('visited_at') && !isoDate('visited_at'))
    invalid('visited_at', 'Input should be a valid datetime');
  if (has('setting')) check.oneOf(body.setting, ['setting'], ['clinic', 'video'] as const);
  if (has('medication_state') && !(partial && body.medication_state === null)) {
    check.oneOf(body.medication_state, ['medication_state'], ['on', 'off'] as const);
  }
  if (has('last_dose_at') && body.last_dose_at !== null && !isoDate('last_dose_at')) {
    invalid('last_dose_at', 'Input should be a valid datetime');
  }
  optionalInt('updrs_part3_total', 0, 132);
  optionalInt('rest_tremor_score', 0, 4);
  if (has('dyskinesia_during_exam') && body.dyskinesia_during_exam !== null) {
    check.oneOf(body.dyskinesia_during_exam, ['dyskinesia_during_exam'], [
      'none',
      'present',
      'interfered',
    ] as const);
  }
  optionalNumber('off_hours_per_day', 0, 24);
  optionalNumber('dyskinesia_hours_per_day', 0, 24);
  if (
    has('hoehn_yahr') &&
    body.hoehn_yahr !== null &&
    !HOEHN_YAHR.includes(body.hoehn_yahr as number)
  ) {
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
    if (has(key) && bp !== null && check.object(bp, [key])) {
      check.integer(bp.systolic, [key, 'systolic'], { min: 50, max: 260 });
      check.integer(bp.diastolic, [key, 'diastolic'], { min: 30, max: 160 });
    }
  }
  if (has('screening') && check.object(body.screening, ['screening'])) {
    const screening = body.screening;
    for (const key of ['mood', 'psychosis', 'impulse_control', 'sleep', 'cognition']) {
      check.oneOf(screening[key], ['screening', key], CONCERNS);
    }
  }
  optionalInt('moca_score', 0, 30);
  if (has('referrals') && check.list(body.referrals, ['referrals'], { min: 0, max: 3 })) {
    (body.referrals as unknown[]).forEach((r, i) => check.oneOf(r, ['referrals', i], REFERRALS));
  }
  if (has('plan') && (typeof body.plan !== 'string' || body.plan.length > 2000)) {
    check.string(body.plan, ['plan'], { min: 0, max: 2000 });
  }
  if (has('note') && (typeof body.note !== 'string' || body.note.length > 5000)) {
    check.string(body.note, ['note'], { min: 0, max: 5000 });
  }
  if (has('exercise_advised') && typeof body.exercise_advised !== 'boolean') {
    extra.push({
      type: 'bool_type',
      loc: ['body', 'exercise_advised'],
      msg: 'Input should be a valid boolean',
    });
  }
  if (
    has('next_visit_on') &&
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

const NO_VISIT = 'No visit with this ID for this patient.';

/** A moment's day on the clinic's clock, as YYYY-MM-DD. */
function dayOf(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const listDueVisits = http.get(apiUrl('/v1/staff/visits/due'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const on = new URL(request.url).searchParams.get('on') ?? '';
  if (!DATE_PATTERN.test(on)) {
    return validationFailed([
      {
        type: 'date_from_datetime_parsing',
        loc: ['query', 'on'],
        msg: 'Input should be a valid date',
      },
    ]);
  }

  const due: ProposedSchemas['DueVisit'][] = [];
  for (const patient of fakePatientsDb.all()) {
    const visits = fakeVisitsDb.visits(patient.id);
    // The visit that booked this day: the last signed one before it.
    const booking = visits.find((v) => v.status === 'signed' && dayOf(v.visited_at) < on);
    if (booking?.next_visit_on !== on) continue;
    const thatDay = visits.filter((v) => dayOf(v.visited_at) === on);
    due.push({
      patient_id: patient.id,
      full_name: patient.full_name,
      last_visit_on: dayOf(booking.visited_at),
      status: thatDay.some((v) => v.status === 'signed')
        ? 'seen'
        : thatDay.some((v) => v.status === 'in_progress')
          ? 'in_progress'
          : 'not_started',
    });
  }
  due.sort((a, b) => a.full_name.localeCompare(b.full_name));
  const body: ProposedSchemas['DueVisitList'] = { due };
  return HttpResponse.json(body);
});

/** A visit in progress for this patient, or the Backend's refusal. */
function openVisit(patientId: string, visitId: string, signedMessage: string) {
  const visit = fakeVisitsDb.visit(patientId, visitId);
  if (!visit) return apiError(404, NO_VISIT);
  if (visit.status === 'signed') return apiError(409, signedMessage);
  return visit;
}

const startVisit = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    const extra: ValidationIssue[] = [];
    if (check.object(body, [])) {
      if (typeof body.visited_at !== 'string' || Number.isNaN(Date.parse(body.visited_at))) {
        extra.push({
          type: 'value_error',
          loc: ['body', 'visited_at'],
          msg: 'Input should be a valid datetime',
        });
      }
      check.oneOf(body.setting, ['setting'], ['clinic', 'video'] as const);
    }
    const issues = [...check.issues, ...extra];
    if (issues.length > 0) return validationFailed(issues);
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);
    if (fakeVisitsDb.visits(params.patientId).some((v) => v.status === 'in_progress')) {
      return apiError(409, 'A visit is already in progress for this patient.');
    }

    const start = body as ProposedSchemas['VisitStart'];
    const visit: ProposedSchemas['Visit'] = {
      id: crypto.randomUUID(),
      visited_at: start.visited_at,
      setting: start.setting,
      medication_state: null,
      last_dose_at: null,
      updrs_part3_total: null,
      rest_tremor_score: null,
      dyskinesia_during_exam: null,
      off_hours_per_day: null,
      dyskinesia_hours_per_day: null,
      hoehn_yahr: null,
      falls_since_last_visit: null,
      freezing_of_gait: null,
      bp_lying: null,
      bp_standing: null,
      screening: {
        mood: 'not_asked',
        psychosis: 'not_asked',
        impulse_control: 'not_asked',
        sleep: 'not_asked',
        cognition: 'not_asked',
      },
      moca_score: null,
      exercise_advised: false,
      referrals: [],
      plan: '',
      next_visit_on: null,
      note: '',
      status: 'in_progress',
      started_at: new Date().toISOString(),
      started_by_name: staff.displayName,
      signed_at: null,
      signed_by_name: null,
    };
    fakeVisitsDb.putVisit(params.patientId, visit);
    fakeAudit.record(staff, 'visit.started', { patientId: params.patientId });
    return HttpResponse.json(visit, { status: 201 });
  },
);

const updateVisit = http.patch<{ patientId: string; visitId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits/:visitId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.visitId, 'visit_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    const extra: ValidationIssue[] = [];
    if (check.object(body, [])) checkVisit(body, check, extra, true);
    const issues = [...check.issues, ...extra];
    if (issues.length > 0) return validationFailed(issues);
    if (staff.role !== 'doctor' && DOCTOR_ONLY.some((key) => key in (body as Body))) {
      return apiError(403, 'Only doctors can record clinical ratings.');
    }

    const visit = openVisit(
      params.patientId,
      params.visitId,
      'This visit is signed. Signed visits don’t change.',
    );
    if (visit instanceof Response) return visit;
    const saved = { ...visit, ...(body as ProposedSchemas['VisitChanges']) };
    fakeVisitsDb.putVisit(params.patientId, saved);
    return HttpResponse.json(saved);
  },
);

const signVisit = http.post<{ patientId: string; visitId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits/:visitId/sign'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    if (staff.role !== 'doctor') return apiError(403, 'Only doctors can sign a visit.');
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.visitId, 'visit_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    const extra: ValidationIssue[] = [];
    if (check.object(body, [])) checkVisit(body, check, extra);
    const issues = [...check.issues, ...extra];
    if (issues.length > 0) return validationFailed(issues);

    const visit = openVisit(params.patientId, params.visitId, 'This visit is already signed.');
    if (visit instanceof Response) return visit;
    const signed: ProposedSchemas['Visit'] = {
      ...visit,
      ...(body as ProposedSchemas['VisitInput']),
      status: 'signed',
      signed_at: new Date().toISOString(),
      signed_by_name: staff.displayName,
    };
    fakeVisitsDb.putVisit(params.patientId, signed);
    fakeAudit.record(staff, 'visit.signed', { patientId: params.patientId });
    return HttpResponse.json(signed);
  },
);

const discardVisit = http.delete<{ patientId: string; visitId: string }>(
  apiUrl('/v1/staff/patients/:patientId/visits/:visitId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId =
      invalidUuid(params.patientId, 'patient_id') ?? invalidUuid(params.visitId, 'visit_id');
    if (badId) return badId;
    const visit = openVisit(
      params.patientId,
      params.visitId,
      'This visit is signed. Signed visits are kept.',
    );
    if (visit instanceof Response) return visit;
    fakeVisitsDb.removeVisit(params.patientId, params.visitId);
    fakeAudit.record(staff, 'visit.discarded', { patientId: params.patientId });
    return new HttpResponse(null, { status: 204 });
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
  listDueVisits,
  startVisit,
  updateVisit,
  signVisit,
  discardVisit,
  listNotes,
  createNote,
  updateNote,
  deleteNote,
  addAddendum,
];
export const resetVisitData = () => fakeVisitsDb.reset();
