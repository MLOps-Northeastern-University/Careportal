import type { PatientDetail, Side } from './patient';

/*
 * The two things about a Parkinson's patient the model needs before it can score
 * their watch's data: the side it affects more, and deep brain stimulation (DBS).
 * Both can be unknown at discharge, so each choice has "Not known yet".
 */

export type SideChoice = Side | 'unknown';
export type DbsChoice = 'yes' | 'no' | 'unknown';

export const SIDE_OPTIONS: { value: SideChoice; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'unknown', label: 'Not known yet' },
];

export const DBS_OPTIONS: { value: DbsChoice; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
  { value: 'unknown', label: 'Not known yet' },
];

export const sideFromChoice = (choice: SideChoice): Side | null =>
  choice === 'unknown' ? null : choice;

export const choiceFromSide = (side: Side | null): SideChoice => side ?? 'unknown';

export const dbsFromChoice = (choice: DbsChoice): boolean | null =>
  choice === 'unknown' ? null : choice === 'yes';

export const choiceFromDbs = (dbs: boolean | null): DbsChoice =>
  dbs === null ? 'unknown' : dbs ? 'yes' : 'no';

/** "Left side, no DBS", or what's still missing. */
export function describeParkinsonsDetails(
  patient: Pick<PatientDetail, 'affectedSide' | 'dbs'>,
): string {
  const side = patient.affectedSide
    ? `${patient.affectedSide === 'left' ? 'Left' : 'Right'} side`
    : 'Side not set';
  const dbs = patient.dbs === null ? 'DBS not set' : patient.dbs ? 'has DBS' : 'no DBS';
  return `${side}, ${dbs}`;
}

/** True when the model has what it needs to score this patient's watch data. */
// The side is needed (the watch's orientation depends on it); DBS not set is scored as no.
export const canBeScored = (patient: Pick<PatientDetail, 'affectedSide' | 'dbs'>): boolean =>
  patient.affectedSide !== null;

export interface ParkinsonsDraft {
  affectedSide: SideChoice;
  dbs: DbsChoice;
}

export function parkinsonsDraft(
  patient: Pick<PatientDetail, 'affectedSide' | 'dbs'>,
): ParkinsonsDraft {
  return { affectedSide: choiceFromSide(patient.affectedSide), dbs: choiceFromDbs(patient.dbs) };
}

/** Only what changed, for PATCH /v1/staff/patients/{id}. */
export function parkinsonsChanges(
  draft: ParkinsonsDraft,
  patient: Pick<PatientDetail, 'affectedSide' | 'dbs'>,
): { affectedSide?: Side | null; dbs?: boolean | null } {
  const changes: { affectedSide?: Side | null; dbs?: boolean | null } = {};
  const side = sideFromChoice(draft.affectedSide);
  const dbs = dbsFromChoice(draft.dbs);
  if (side !== patient.affectedSide) changes.affectedSide = side;
  if (dbs !== patient.dbs) changes.dbs = dbs;
  return changes;
}
