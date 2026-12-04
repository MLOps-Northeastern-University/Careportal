import { describeFlag, type FlagGroup } from './flags';
import type { PatientSummary } from './patient';

export type PatientFilterId = 'all' | 'needs_review' | 'data_issue' | 'archived';

interface PatientFilter {
  id: PatientFilterId;
  label: string;
  matches: (patient: PatientSummary) => boolean;
  /** A list of its own from the Backend (archived patients), rather than part of the main one. */
  separateList?: true;
}

/** The group a patient belongs to, or undefined when they have no flag. */
export function flagGroupOf(patient: PatientSummary): FlagGroup | undefined {
  return patient.flag ? describeFlag(patient.flag).group : undefined;
}

const ALL_PATIENTS: PatientFilter = { id: 'all', label: 'All', matches: () => true };

/**
 * The filter chips above the list, in order. To add one, add an entry here.
 * Filtering happens in the portal for now. Move it to a Backend parameter once one exists.
 */
export const PATIENT_FILTERS: readonly PatientFilter[] = [
  ALL_PATIENTS,
  {
    id: 'needs_review',
    label: 'Needs review',
    matches: (patient) => flagGroupOf(patient) === 'needs_review',
  },
  {
    id: 'data_issue',
    label: 'Data issues',
    matches: (patient) => flagGroupOf(patient) === 'data_issue',
  },
  // The Backend leaves archived patients out of the main list and sends them on their own.
  { id: 'archived', label: 'Archived', matches: () => true, separateList: true },
];

/** Whether a filter shows the archived patients, which the Backend lists separately. */
export function showsArchived(filterId: PatientFilterId): boolean {
  return PATIENT_FILTERS.some((filter) => filter.id === filterId && filter.separateList);
}

/** Narrows a string (e.g. from a toggle group) to a known filter. */
export function isPatientFilterId(value: string): value is PatientFilterId {
  return PATIENT_FILTERS.some((filter) => filter.id === value);
}

/** Most urgent first. Patients without a flag come last. */
const GROUP_ORDER: Record<FlagGroup, number> = { needs_review: 0, data_issue: 1, stable: 2 };
const NO_FLAG_ORDER = 3;

function urgency(patient: PatientSummary): number {
  const group = flagGroupOf(patient);
  return group === undefined ? NO_FLAG_ORDER : GROUP_ORDER[group];
}

/** The patients to show: matching the filter, most urgent first, then by name. Doesn't change its input. */
export function visiblePatients(
  patients: readonly PatientSummary[],
  filterId: PatientFilterId,
): PatientSummary[] {
  const filter = PATIENT_FILTERS.find((f) => f.id === filterId) ?? ALL_PATIENTS;
  return patients
    .filter(filter.matches)
    .toSorted((a, b) => urgency(a) - urgency(b) || a.fullName.localeCompare(b.fullName));
}

/**
 * How many patients each filter chip would show, from the main list. Archived patients
 * aren't in it, so their chip has no count.
 */
export function filterCounts(
  patients: readonly PatientSummary[],
): Partial<Record<PatientFilterId, number>> {
  return Object.fromEntries(
    PATIENT_FILTERS.filter((filter) => !filter.separateList).map((filter) => [
      filter.id,
      patients.filter(filter.matches).length,
    ]),
  );
}
