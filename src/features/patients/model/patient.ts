import type { Medicine } from './medicine';

/**
 * The portal's own patient types. Screens use these, never the Backend's shapes,
 * so a Backend change is absorbed in one mapper (../api/mappers.ts).
 */

export type EnrollmentStatus = 'pending' | 'active' | 'ended';

export type Sex = 'female' | 'male' | 'other';

/** The side Parkinson's affects more. The watch goes on that wrist. */
export type Side = 'left' | 'right';

/** Something about a patient that the care team should know at a glance. See ./flags.ts. */
export interface PatientFlag {
  /** Which kind of flag, e.g. "off_time_increase". Unknown kinds are still shown, generically. */
  kind: string;
  /** The number the flag is about. Its unit depends on the kind (hours or a 0–1 fraction). */
  value?: number;
}

/** One row of the patient list. */
export interface PatientSummary {
  id: string;
  fullName: string;
  conditions: string[];
  status: EnrollmentStatus;
  /** Never enrolled and the one-time code has run out. */
  codeExpired: boolean;
  createdAt: Date;
  enrolledAt: Date | null;

  // Shown when the Backend sends them; an older Backend leaves them out.
  age?: number;
  sex?: Sex;
  flag?: PatientFlag;
  /** When they were archived. Only archived patients have it. */
  archivedAt?: Date;
}

/** Everything about one patient, for their page. */
export interface PatientDetail {
  id: string;
  fullName: string;
  phone: string;
  age: number;
  sex: Sex;
  conditions: string[];
  createdAt: Date;
  /** The staff account that registered them. */
  createdBy: string | null;
  status: EnrollmentStatus;
  codeExpired: boolean;
  codeExpiresAt: Date | null;
  enrolledAt: Date | null;
  monitoringDays: number;
  /** Known once they've enrolled. */
  monitoringEndsAt: Date | null;
  pushNotificationsOn: boolean;
  /** Current medicines, by name. */
  prescription: Medicine[];
  /**
   * Parkinson's: the side it affects more, and whether they have deep brain
   * stimulation. Null until the care team knows. The model needs both to score
   * the watch's data, so a patient without them isn't scored.
   */
  affectedSide: Side | null;
  dbs: boolean | null;
  /** When they were archived: out of the lists and notifications, records kept. Null if not. */
  archivedAt: Date | null;
}

/** One page of the patient list, plus how many patients match in total. */
export interface PatientPage {
  patients: PatientSummary[];
  total: number;
}

/** A plain-language status, shown when a patient has no flag. */
export function describeStatus(patient: Pick<PatientSummary, 'status' | 'codeExpired'>): string {
  switch (patient.status) {
    case 'pending':
      return patient.codeExpired ? 'Enrollment code expired' : 'Waiting to enroll';
    case 'active':
      return 'Monitoring active';
    case 'ended':
      return 'Monitoring ended';
  }
}

const SEX_SHORT: Record<Sex, string> = { female: 'F', male: 'M', other: '' };

/** "68 F", "71 M", or "" when the Backend doesn't send age or sex. */
export function describeAgeAndSex(patient: Pick<PatientSummary, 'age' | 'sex'>): string {
  return [patient.age, patient.sex && SEX_SHORT[patient.sex]].filter(Boolean).join(' ');
}
