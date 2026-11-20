import type { Side } from './parkinsons';
import type { Sex } from './patient';

/** The conditions the portal registers patients for. MedNova is for Parkinson's. */
export type Condition = 'parkinsons';

/** How long monitoring lasts unless staff choose otherwise. Matches the Backend's default. */
export const DEFAULT_MONITORING_DAYS = 30;

/** The Backend accepts 1 to 90 days. */
export const MONITORING_DAYS_RANGE = { min: 1, max: 90 } as const;

/** What staff enter to register a patient at discharge. */
export interface NewPatient {
  fullName: string;
  phone: string;
  age: number;
  sex: Sex;
  conditions: Condition[];
  /** Within MONITORING_DAYS_RANGE. The form starts at DEFAULT_MONITORING_DAYS. */
  monitoringDays: number;
  /** Null when not known yet. See ./parkinsons.ts. */
  affectedSide: Side | null;
  dbs: boolean | null;
}

/**
 * The result of registering a patient. The code is shown once, on the discharge
 * sheet, and never stored by the portal.
 */
export interface EnrollmentCode {
  patientId: string;
  /** Like "K7QM-3XPA". */
  code: string;
  expiresAt: Date;
  conditions: string[];
  monitoringDays: number;
}
