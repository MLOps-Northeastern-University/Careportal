import { proposedBackend, unwrap } from '@/api/client';
import type { ProposedSchemas } from '@/api/schemas';
import type { Note, NoteInput } from '../model/note';
import type { Visit, VisitInput } from '../model/visit';

/*
 * Visit and note endpoints, proposed to the Backend (openapi/proposed.json). The
 * only code that knows these paths and shapes.
 */

const toDate = (iso: string) => new Date(iso);
const toDateOrNull = (iso: string | null) => (iso === null ? null : new Date(iso));

export function toVisit(v: ProposedSchemas['Visit']): Visit {
  return {
    id: v.id,
    visitedAt: toDate(v.visited_at),
    setting: v.setting,
    medicationState: v.medication_state,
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
    clinicianName: v.clinician_name,
    recordedAt: toDate(v.recorded_at),
  };
}

export function toVisitInput(v: VisitInput): ProposedSchemas['VisitInput'] {
  return {
    visited_at: v.visitedAt.toISOString(),
    setting: v.setting,
    medication_state: v.medicationState,
    last_dose_at: v.lastDoseAt?.toISOString() ?? null,
    updrs_part3_total: v.updrsPart3Total,
    rest_tremor_score: v.restTremorScore,
    dyskinesia_during_exam: v.dyskinesiaDuringExam,
    off_hours_per_day: v.offHoursPerDay,
    dyskinesia_hours_per_day: v.dyskinesiaHoursPerDay,
    hoehn_yahr: v.hoehnYahr as ProposedSchemas['VisitInput']['hoehn_yahr'],
    falls_since_last_visit: v.fallsSinceLastVisit,
    freezing_of_gait: v.freezingOfGait,
    bp_lying: v.bpLying,
    bp_standing: v.bpStanding,
    screening: { ...v.screening },
    moca_score: v.mocaScore,
    exercise_advised: v.exerciseAdvised,
    referrals: v.referrals,
    plan: v.plan,
    next_visit_on: v.nextVisitOn,
  };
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

export async function recordVisit(patientId: string, visit: VisitInput): Promise<Visit> {
  const data = await unwrap(
    proposedBackend.POST('/v1/staff/patients/{patient_id}/visits', {
      params: patientPath(patientId),
      body: toVisitInput(visit),
    }),
  );
  return toVisit(data);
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
