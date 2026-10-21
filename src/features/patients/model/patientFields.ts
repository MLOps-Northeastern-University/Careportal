/*
 * Checks for the patient fields staff type, with the Backend's limits
 * (CreatePatientRequest and PatientUpdate). Shared by every form that edits them.
 */

export type FieldCheck<T> = { ok: true; value: T } | { ok: false; error: string };

export const NAME_MAX_LENGTH = 200;
export const PHONE_LENGTH = { min: 7, max: 30 } as const;
// The Backend's pattern: digits, spaces, +, -, and brackets.
const PHONE_PATTERN = /^[0-9+\-() ]+$/;
const WHOLE_NUMBER = /^\d+$/;

export function checkFullName(text: string): FieldCheck<string> {
  const value = text.trim();
  if (!value) return { ok: false, error: "Enter the patient's full name." };
  if (value.length > NAME_MAX_LENGTH) {
    return { ok: false, error: `Use at most ${NAME_MAX_LENGTH} characters.` };
  }
  return { ok: true, value };
}

export function checkPhone(text: string): FieldCheck<string> {
  const value = text.trim();
  if (!value) return { ok: false, error: 'Enter a phone number the care team can reach them on.' };
  if (!PHONE_PATTERN.test(value)) {
    return { ok: false, error: 'Use only digits, spaces, +, - and brackets.' };
  }
  if (value.length < PHONE_LENGTH.min || value.length > PHONE_LENGTH.max) {
    return { ok: false, error: `Use ${PHONE_LENGTH.min} to ${PHONE_LENGTH.max} characters.` };
  }
  return { ok: true, value };
}

/** A whole number in a range, typed as text. `error` says what's allowed. */
export function checkWholeNumber(
  text: string,
  { min, max }: { min: number; max: number },
  error: string,
): FieldCheck<number> {
  const trimmed = text.trim();
  const value = Number(trimmed);
  if (!WHOLE_NUMBER.test(trimmed) || value < min || value > max) return { ok: false, error };
  return { ok: true, value };
}

/** A decimal number in a range, typed as text ("1.5"). */
export function checkNumber(
  text: string,
  { min, max }: { min: number; max: number },
  error: string,
): FieldCheck<number> {
  const trimmed = text.trim();
  const value = Number(trimmed);
  if (!trimmed || !Number.isFinite(value) || value < min || value > max) {
    return { ok: false, error };
  }
  return { ok: true, value };
}
