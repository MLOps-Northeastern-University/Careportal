import type { Medicine, MedicineInput } from './medicine';
import { findMedicine } from './parkinsonsMedicines';

/** The Backend's limits on a prescription (PrescriptionUpdate), checked before sending. */
export const PRESCRIPTION_LIMITS = {
  medicines: 20,
  nameLength: 200,
  doseLength: 100,
  timesPerMedicine: 12,
} as const;

/** The choice that lets staff type a medicine or a strength that isn't listed. */
export const OTHER = 'other';

/** One medicine as staff are entering it. `key` only tells React which row is which. */
export interface MedicineDraft {
  key: string;
  /** A listed medicine's name, OTHER, or '' before one is chosen. */
  medicine: string;
  /** The name typed when medicine is OTHER. */
  otherName: string;
  /** One of the medicine's strengths, OTHER, or '' before one is chosen. */
  strength: string;
  /** The dose typed when strength is OTHER. */
  otherDose: string;
  /** Times of day, 24-hour "HH:MM", as entered; '' for one still to be set. */
  times: string[];
}

export type MedicineDraftErrors = Partial<Record<'name' | 'dose' | 'times', string>>;

export type PrescriptionCheck =
  { ok: true; medicines: MedicineInput[] } | { ok: false; errors: MedicineDraftErrors[] };

export function emptyMedicineDraft(): MedicineDraft {
  return {
    key: crypto.randomUUID(),
    medicine: '',
    otherName: '',
    strength: '',
    otherDose: '',
    times: [],
  };
}

/** A saved medicine as the form shows it: a listed one where the name is known, else Other. */
export function draftsFromPrescription(prescription: readonly Medicine[]): MedicineDraft[] {
  return prescription.map((saved) => {
    const listed = findMedicine(saved.name);
    const strength = listed?.strengths.includes(saved.dose) ? saved.dose : OTHER;
    return {
      key: saved.id,
      medicine: listed ? listed.name : OTHER,
      otherName: listed ? '' : saved.name,
      strength,
      otherDose: strength === OTHER ? saved.dose : '',
      times: [...saved.times],
    };
  });
}

/** The name and dose a draft stands for. */
export function draftName(draft: MedicineDraft): string {
  return draft.medicine === OTHER ? draft.otherName.trim() : draft.medicine;
}

export function draftDose(draft: MedicineDraft): string {
  return draft.strength === OTHER ? draft.otherDose.trim() : draft.strength;
}

type MedicineCheck =
  { ok: true; medicine: MedicineInput } | { ok: false; errors: MedicineDraftErrors };

function checkMedicine(draft: MedicineDraft): MedicineCheck {
  const errors: MedicineDraftErrors = {};
  const name = draftName(draft);
  const dose = draftDose(draft);

  if (draft.medicine === '') errors.name = 'Choose the medicine.';
  else if (!name) errors.name = 'Enter the medicine.';
  else if (name.length > PRESCRIPTION_LIMITS.nameLength)
    errors.name = `Use at most ${PRESCRIPTION_LIMITS.nameLength} characters.`;

  if (draft.strength === '') errors.dose = 'Choose the strength.';
  else if (!dose) errors.dose = 'Enter the dose, for example 100/25 mg.';
  else if (dose.length > PRESCRIPTION_LIMITS.doseLength)
    errors.dose = `Use at most ${PRESCRIPTION_LIMITS.doseLength} characters.`;

  // Earliest first, each time once, as the Backend keeps them.
  const times = [...new Set(draft.times.filter(Boolean))].sort();
  if (draft.times.some((t) => t === '')) errors.times = 'Set each time, or remove it.';
  else if (times.length === 0) errors.times = 'Add at least one time.';
  else if (times.length > PRESCRIPTION_LIMITS.timesPerMedicine)
    errors.times = `Use at most ${PRESCRIPTION_LIMITS.timesPerMedicine} times a day.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, medicine: { name, dose, times } };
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

/** The time a new one starts at: four hours after the latest, or 8 am. */
export function nextDoseTime(times: readonly string[]): string {
  const set = times.filter(Boolean).sort();
  const last = set.at(-1);
  if (!last) return '08:00';
  const [h = 0, m = 0] = last.split(':').map(Number);
  const next = Math.min(h + 4, 23);
  return `${String(next).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
