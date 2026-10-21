import { proposedBackend, unwrap } from '@/api/client';
import type { ProposedSchemas } from '@/api/schemas';
import type { Note, NoteInput } from '../model/note';
import type { DueVisit } from '../model/due';
import type { Visit, VisitChanges, VisitInput, VisitSetting } from '../model/visit';

/*
 * Visit and note endpoints, proposed to the Backend (openapi/proposed.json). The
 * only code that knows these paths and shapes.
 */

const toDate = (iso: string) => new Date(iso);
const toDateOrNull = (iso: string | null) => (iso === null ? null : new Date(iso));

export function toVisit(v: ProposedSchemas['Visit']): Visit {
  const fields = {
    id: v.id,
    visitedAt: toDate(v.visited_at),
    setting: v.setting,
    lastDoseAt: toDateOrNull(v.last_dose_at),
    updrsPart3Total: v.updrs_part3_total,
    restTremorScore: v.rest_tremor_score,
    dyskinesiaDuringExam: v.dyskinesia_during_exam,
    offHoursPerDay: v.off_hours_per_day,
    dyskinesiaHoursPerDay: v.dyskinesia_hours_per_day,
    hoehnYahr: v.hoehn_yahr,
    fallsSinceLastVisit: v.falls_since_last_visit,
    freezingOfGait: v.freezing_of_gait,
    bpLying: v.bp_lying,
    bpStanding: v.bp_standing,
    screening: {
      mood: v.screening.mood,
      psychosis: v.screening.psychosis,
      impulse_control: v.screening.impulse_control,
      sleep: v.screening.sleep,
      cognition: v.screening.cognition,
    },
    mocaScore: v.moca_score,
    exerciseAdvised: v.exercise_advised,
    referrals: v.referrals,
    plan: v.plan,
    nextVisitOn: v.next_visit_on,
    note: v.note,
    startedAt: toDate(v.started_at),
    startedByName: v.started_by_name,
  };
  // The Backend guarantees a signed visit has ON or OFF and a signer; check, not assume.
  if (v.status === 'signed' && v.medication_state && v.signed_at && v.signed_by_name) {
    return {
      ...fields,
      status: 'signed',
      medicationState: v.medication_state,
      signedAt: toDate(v.signed_at),
      clinicianName: v.signed_by_name,
    };
  }
  return {
    ...fields,
    status: 'in_progress',
    medicationState: v.medication_state,
    signedAt: null,
    clinicianName: null,
  };
}

const iso = (d: Date | null | undefined) => (d == null ? d : d.toISOString());

/** Only the fields given, in the Backend's names, for saving a visit in progress. */
export function toVisitChanges(c: VisitChanges): ProposedSchemas['VisitChanges'] {
  const body: ProposedSchemas['VisitChanges'] = {};
  const set = <K extends keyof ProposedSchemas['VisitChanges']>(
    key: K,
    value: ProposedSchemas['VisitChanges'][K] | undefined,
  ) => {
    if (value !== undefined) body[key] = value;
  };
  set('visited_at', c.visitedAt?.toISOString());
  set('setting', c.setting);
  set('medication_state', c.medicationState);
  set('last_dose_at', iso(c.lastDoseAt));
  set('updrs_part3_total', c.updrsPart3Total);
  set('rest_tremor_score', c.restTremorScore);
  set('dyskinesia_during_exam', c.dyskinesiaDuringExam);
  set('off_hours_per_day', c.offHoursPerDay);
  set('dyskinesia_hours_per_day', c.dyskinesiaHoursPerDay);
  set('hoehn_yahr', c.hoehnYahr as ProposedSchemas['VisitChanges']['hoehn_yahr']);
  set('falls_since_last_visit', c.fallsSinceLastVisit);
  set('freezing_of_gait', c.freezingOfGait);
  set('bp_lying', c.bpLying);
  set('bp_standing', c.bpStanding);
  set('screening', c.screening && { ...c.screening });
  set('moca_score', c.mocaScore);
  set('exercise_advised', c.exerciseAdvised);
  set('referrals', c.referrals);
  set('plan', c.plan);
  set('next_visit_on', c.nextVisitOn);
  set('note', c.note);
  return body;
}

export function toVisitInput(v: VisitInput): ProposedSchemas['VisitInput'] {
  return {
    ...toVisitChanges(v),
    medication_state: v.medicationState,
  } as ProposedSchemas['VisitInput'];
}

export function toNote(n: ProposedSchemas['Note']): Note {
  return {
    id: n.id,
    kind: n.kind,
    body: n.body,
    authorUid: n.author_uid,
    authorName: n.author_name,
    authorRole: n.author_role,
    createdAt: toDate(n.created_at),
    updatedAt: toDate(n.updated_at),
    signedAt: toDateOrNull(n.signed_at),
    addenda: n.addenda.map((a) => ({
      id: a.id,
      body: a.body,
      authorName: a.author_name,
      createdAt: toDate(a.created_at),
    })),
  };
}

const patientPath = (patientId: string) => ({ path: { patient_id: patientId } });
const visitPath = (patientId: string, visitId: string) => ({
  path: { patient_id: patientId, visit_id: visitId },
});
const notePath = (patientId: string, noteId: string) => ({
  path: { patient_id: patientId, note_id: noteId },
});

export async function listVisits(patientId: string, signal?: AbortSignal): Promise<Visit[]> {
  const data = await unwrap(
    proposedBackend.GET('/v1/staff/patients/{patient_id}/visits', {
      params: patientPath(patientId),
      signal,
    }),
  );
  return data.visits.map(toVisit);
}

/** Patients due to be seen on a day (YYYY-MM-DD), and how far each visit has got. */
export async function listDueVisits(on: string, signal?: AbortSignal): Promise<DueVisit[]> {
  const data = await unwrap(
    proposedBackend.GET('/v1/staff/visits/due', { params: { query: { on } }, signal }),
  );
  return data.due.map((d) => ({
    patientId: d.patient_id,
    fullName: d.full_name,
    lastVisitOn: d.last_visit_on,
    status: d.status,
  }));
}

/** Starts a visit in progress: a nurse taking the intake, or the doctor. */
export async function startVisit(
  patientId: string,
  start: { visitedAt: Date; setting: VisitSetting },
): Promise<Visit> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/visits', {
      params: patientPath(patientId),
      body: { visited_at: start.visitedAt.toISOString(), setting: start.setting },
    }),
  );
  return toVisit(data);
}

/** Saves the fields given on a visit in progress. */
export async function updateVisit(
  patientId: string,
  visitId: string,
  changes: VisitChanges,
): Promise<Visit> {
  const data = await unwrap(
    proposedBackend.PATCH('/v1/staff/patients/{patient_id}/visits/{visit_id}', {
      params: visitPath(patientId, visitId),
      body: toVisitChanges(changes),
    }),
  );
  return toVisit(data);
}

/** Saves the whole visit and locks it. Doctors only. */
export async function signVisit(
  patientId: string,
  visitId: string,
  visit: VisitInput,
): Promise<Visit> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/visits/{visit_id}/sign', {
      params: visitPath(patientId, visitId),
      body: toVisitInput(visit),
    }),
  );
  return toVisit(data);
}

/** Throws away a visit in progress, e.g. one started for the wrong patient. */
export async function discardVisit(patientId: string, visitId: string): Promise<void> {
  await unwrap(
    proposedBackend.DELETE('/v1/staff/patients/{patient_id}/visits/{visit_id}', {
      params: visitPath(patientId, visitId),
    }),
  );
}

export async function listNotes(patientId: string, signal?: AbortSignal): Promise<Note[]> {
  const data = await unwrap(
    proposedBackend.GET('/v1/staff/patients/{patient_id}/notes', {
      params: patientPath(patientId),
      signal,
    }),
  );
  return data.notes.map(toNote);
}

export async function createNote(patientId: string, note: NoteInput): Promise<Note> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/notes', {
      params: patientPath(patientId),
      body: { kind: note.kind, body: note.body.trim(), sign: note.sign },
    }),
  );
  return toNote(data);
}

export async function updateNote(
  patientId: string,
  noteId: string,
  change: { body?: string; sign?: true },
): Promise<Note> {
  const data = await unwrap(
    proposedBackend.PATCH('/v1/staff/patients/{patient_id}/notes/{note_id}', {
      params: notePath(patientId, noteId),
      body: change.body === undefined ? change : { ...change, body: change.body.trim() },
    }),
  );
  return toNote(data);
}

export async function deleteNote(patientId: string, noteId: string): Promise<void> {
  await unwrap(
    proposedBackend.DELETE('/v1/staff/patients/{patient_id}/notes/{note_id}', {
      params: notePath(patientId, noteId),
    }),
  );
}

export async function addAddendum(patientId: string, noteId: string, body: string): Promise<Note> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/notes/{note_id}/addenda', {
      params: notePath(patientId, noteId),
      body: { body: body.trim() },
    }),
  );
  return toNote(data);
}
