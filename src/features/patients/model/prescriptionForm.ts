import { describeDoseTimes, parseDoseTimes } from './doseTimes';
import type { Medicine, MedicineInput } from './medicine';

/** The Backend's limits on a prescription (PrescriptionUpdate), checked before sending. */
export const PRESCRIPTION_LIMITS = {
  medicines: 20,
  nameLength: 200,
  doseLength: 100,
  timesPerMedicine: 12,
} as const;

/** One medicine as staff are typing it. `key` only tells React which row is which. */
export interface MedicineDraft {
  key: string;
  name: string;
  dose: string;
  /** As typed: "7 am, 11 am, 3 pm". */
  times: string;
}

export type MedicineDraftErrors = Partial<Record<'name' | 'dose' | 'times', string>>;

export type PrescriptionCheck =
  { ok: true; medicines: MedicineInput[] } | { ok: false; errors: MedicineDraftErrors[] };

export function emptyMedicineDraft(): MedicineDraft {
  return { key: crypto.randomUUID(), name: '', dose: '', times: '' };
}

export function draftsFromPrescription(prescription: readonly Medicine[]): MedicineDraft[] {
  return prescription.map((medicine) => ({
    key: medicine.id,
    name: medicine.name,
    dose: medicine.dose,
    times: describeDoseTimes(medicine.times),
  }));
}

type MedicineCheck =
  { ok: true; medicine: MedicineInput } | { ok: false; errors: MedicineDraftErrors };

function checkMedicine(draft: MedicineDraft): MedicineCheck {
  const errors: MedicineDraftErrors = {};
  const name = draft.name.trim();
  const dose = draft.dose.trim();

  if (!name) errors.name = 'Enter the medicine.';
  else if (name.length > PRESCRIPTION_LIMITS.nameLength)
    errors.name = `Use at most ${PRESCRIPTION_LIMITS.nameLength} characters.`;

  if (!dose) errors.dose = 'Enter the dose, for example 100/25 mg.';
  else if (dose.length > PRESCRIPTION_LIMITS.doseLength)
    errors.dose = `Use at most ${PRESCRIPTION_LIMITS.doseLength} characters.`;

  const parsed = parseDoseTimes(draft.times);
  if (!parsed.ok) errors.times = `"${parsed.invalid}" isn't a time. Use 7 am or 07:00.`;
  else if (parsed.times.length === 0) errors.times = 'Enter at least one time.';
  else if (parsed.times.length > PRESCRIPTION_LIMITS.timesPerMedicine)
    errors.times = `Use at most ${PRESCRIPTION_LIMITS.timesPerMedicine} times a day.`;

  if (!parsed.ok || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, medicine: { name, dose, times: parsed.times } };
}

/**
 * Check every row the way the Backend will, so staff see problems next to the
 * field instead of after saving. An empty list is allowed: it stops every medicine.
 */
export function checkPrescription(drafts: readonly MedicineDraft[]): PrescriptionCheck {
  const checks = drafts.map(checkMedicine);
  const medicines = checks.flatMap((check) => (check.ok ? [check.medicine] : []));
  if (medicines.length === checks.length) return { ok: true, medicines };
  return { ok: false, errors: checks.map((check) => (check.ok ? {} : check.errors)) };
}
