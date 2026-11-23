import { DEFAULT_MONITORING_DAYS, MONITORING_DAYS_RANGE, type NewPatient } from './enrollment';
import {
  dbsFromChoice,
  sideFromChoice,
  type DbsChoice,
  type SideChoice,
} from './parkinsonsDetails';
import type { Sex } from './patient';
import {
  checkFullName,
  checkPhone,
  checkWholeNumber,
  NAME_MAX_LENGTH,
  PHONE_LENGTH,
} from './patientFields';

/** The Backend's limits on a new patient (CreatePatientRequest), checked before sending. */
export const REGISTRATION_LIMITS = {
  nameLength: NAME_MAX_LENGTH,
  phoneLength: PHONE_LENGTH,
  age: { min: 0, max: 120 },
  monitoringDays: MONITORING_DAYS_RANGE,
} as const;

/** The form as staff are filling it in: everything as typed. */
export interface RegistrationDraft {
  fullName: string;
  phone: string;
  age: string;
  sex: Sex | '';
  monitoringDays: string;
  /** Optional: "unknown" sends nothing, and the care team sets it later. */
  affectedSide: SideChoice;
  dbs: DbsChoice;
}

export type RegistrationErrors = Partial<Record<keyof RegistrationDraft, string>>;

export type RegistrationCheck =
  { ok: true; patient: NewPatient } | { ok: false; errors: RegistrationErrors };

export const SEX_OPTIONS: { value: Sex; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

export function emptyRegistration(): RegistrationDraft {
  return {
    fullName: '',
    phone: '',
    age: '',
    sex: '',
    monitoringDays: String(DEFAULT_MONITORING_DAYS),
    affectedSide: 'unknown',
    dbs: 'unknown',
  };
}

/** Check the form the way the Backend will, so staff see problems next to the field. */
export function checkRegistration(draft: RegistrationDraft): RegistrationCheck {
  const { age: ageRange, monitoringDays: daysRange } = REGISTRATION_LIMITS;
  const fullName = checkFullName(draft.fullName);
  const phone = checkPhone(draft.phone);
  const age = checkWholeNumber(
    draft.age,
    ageRange,
    `Enter an age from ${ageRange.min} to ${ageRange.max}.`,
  );
  const monitoringDays = checkWholeNumber(
    draft.monitoringDays,
    daysRange,
    `Enter ${daysRange.min} to ${daysRange.max} days.`,
  );

  if (fullName.ok && phone.ok && age.ok && monitoringDays.ok && draft.sex !== '') {
    return {
      ok: true,
      patient: {
        fullName: fullName.value,
        phone: phone.value,
        age: age.value,
        sex: draft.sex,
        conditions: ['parkinsons'],
        monitoringDays: monitoringDays.value,
        affectedSide: sideFromChoice(draft.affectedSide),
        dbs: dbsFromChoice(draft.dbs),
      },
    };
  }

  const errors: RegistrationErrors = {};
  if (!fullName.ok) errors.fullName = fullName.error;
  if (!phone.ok) errors.phone = phone.error;
  if (!age.ok) errors.age = age.error;
  if (draft.sex === '') errors.sex = 'Choose one.';
  if (!monitoringDays.ok) errors.monitoringDays = monitoringDays.error;
  return { ok: false, errors };
}
