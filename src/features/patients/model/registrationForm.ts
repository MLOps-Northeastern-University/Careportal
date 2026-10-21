import { DEFAULT_MONITORING_DAYS, MONITORING_DAYS_RANGE, type NewPatient } from './enrollment';
import type { Sex } from './patient';

/** The Backend's limits on a new patient (CreatePatientRequest), checked before sending. */
export const REGISTRATION_LIMITS = {
  nameLength: 200,
  phoneLength: { min: 7, max: 30 },
  age: { min: 0, max: 120 },
  monitoringDays: MONITORING_DAYS_RANGE,
} as const;

// The Backend's pattern: digits, spaces, +, -, and brackets.
const PHONE_PATTERN = /^[0-9+\-() ]+$/;
const WHOLE_NUMBER = /^\d+$/;

/** The form as staff are filling it in: everything as typed. */
export interface RegistrationDraft {
  fullName: string;
  phone: string;
  age: string;
  sex: Sex | '';
  monitoringDays: string;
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
  };
}

function wholeNumberIn(text: string, { min, max }: { min: number; max: number }): number | null {
  const trimmed = text.trim();
  if (!WHOLE_NUMBER.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : null;
}

/** Check the form the way the Backend will, so staff see problems next to the field. */
export function checkRegistration(draft: RegistrationDraft): RegistrationCheck {
  const errors: RegistrationErrors = {};
  const fullName = draft.fullName.trim();
  const phone = draft.phone.trim();
  const { phoneLength, age: ageRange, monitoringDays: daysRange } = REGISTRATION_LIMITS;

  if (!fullName) errors.fullName = "Enter the patient's full name.";
  else if (fullName.length > REGISTRATION_LIMITS.nameLength)
    errors.fullName = `Use at most ${REGISTRATION_LIMITS.nameLength} characters.`;

  if (!phone) errors.phone = 'Enter a phone number the care team can reach them on.';
  else if (!PHONE_PATTERN.test(phone)) errors.phone = 'Use only digits, spaces, +, - and brackets.';
  else if (phone.length < phoneLength.min || phone.length > phoneLength.max)
    errors.phone = `Use ${phoneLength.min} to ${phoneLength.max} characters.`;

  const age = wholeNumberIn(draft.age, ageRange);
  if (age === null) errors.age = `Enter an age from ${ageRange.min} to ${ageRange.max}.`;

  if (draft.sex === '') errors.sex = 'Choose one.';

  const monitoringDays = wholeNumberIn(draft.monitoringDays, daysRange);
  if (monitoringDays === null)
    errors.monitoringDays = `Enter ${daysRange.min} to ${daysRange.max} days.`;

  if (age === null || monitoringDays === null || draft.sex === '' || Object.keys(errors).length) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    patient: { fullName, phone, age, sex: draft.sex, conditions: ['parkinsons'], monitoringDays },
  };
}
