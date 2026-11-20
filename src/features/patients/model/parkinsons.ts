/*
 * Two things about a Parkinson's patient the symptom model uses: the side the
 * disease affects more, and whether they have deep brain stimulation (DBS).
 * Often not known at discharge, so both can stay "not known yet" (null) and be
 * set later on the patient's page.
 */

export type Side = 'left' | 'right';

/** As chosen in a form, where "not known yet" is a choice of its own. */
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

export const toSideChoice = (side: Side | null): SideChoice => side ?? 'unknown';
export const fromSideChoice = (choice: SideChoice): Side | null =>
  choice === 'unknown' ? null : choice;

export function toDbsChoice(dbs: boolean | null): DbsChoice {
  if (dbs === null) return 'unknown';
  return dbs ? 'yes' : 'no';
}
export function fromDbsChoice(choice: DbsChoice): boolean | null {
  if (choice === 'unknown') return null;
  return choice === 'yes';
}

/** "Left", "Right" or "Not known yet". */
export const describeSide = (side: Side | null): string =>
  SIDE_OPTIONS.find((option) => option.value === toSideChoice(side))?.label ?? '';

/** "Yes", "No" or "Not known yet". */
export const describeDbs = (dbs: boolean | null): string =>
  DBS_OPTIONS.find((option) => option.value === toDbsChoice(dbs))?.label ?? '';
