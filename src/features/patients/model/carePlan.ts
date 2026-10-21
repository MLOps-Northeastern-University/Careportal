import { formatHours, formatPercent } from '@/lib/format';
import { MONITORING_DAYS_RANGE } from './enrollment';
import { monitoringProgress } from './monitoringPeriod';
import type { PatientDetail } from './patient';
import { checkFullName, checkNumber, checkPhone, checkWholeNumber } from './patientFields';

export type Wrist = 'left' | 'right';

/** When the patient gets flagged in the list. Hours a day, or 0–1 shares. */
export interface AlertThresholds {
  offHoursIncrease: number;
  dyskinesiaHours: number;
  missedDoseShare: number;
  lowWearShare: number;
}

export interface CarePlan {
  watchWrist: Wrist | null;
  alertThresholds: AlertThresholds;
  usesClinicDefaults: boolean;
  updatedAt: Date | null;
  /** A staff member's name. */
  updatedBy: string | null;
}

export interface CarePlanUpdate {
  watchWrist: Wrist;
  alertThresholds: AlertThresholds;
}

/** What staff can correct about a patient. Only what changed is sent. */
export type PatientUpdate = Partial<Pick<PatientDetail, 'fullName' | 'phone' | 'monitoringDays'>>;

/**
 * Each threshold: its label, unit and the Backend's range (AlertThresholds). A
 * registry, so adding a threshold means adding an entry here and in the form state.
 */
export const THRESHOLDS: {
  key: keyof AlertThresholds;
  label: string;
  hint: string;
  unit: 'hours' | 'percent';
  range: { min: number; max: number };
}[] = [
  {
    key: 'offHoursIncrease',
    label: 'OFF time up by',
    hint: 'Hours a day more than in the first week.',
    unit: 'hours',
    range: { min: 0.25, max: 6 },
  },
  {
    key: 'dyskinesiaHours',
    label: 'Dyskinesia above',
    hint: 'Hours a day.',
    unit: 'hours',
    range: { min: 0.25, max: 12 },
  },
  {
    key: 'missedDoseShare',
    label: 'Doses not logged above',
    hint: 'Percent of doses over a week.',
    unit: 'percent',
    range: { min: 0.05, max: 1 },
  },
  {
    key: 'lowWearShare',
    label: 'Watch worn below',
    hint: 'Percent of waking hours. Flagged as a data issue.',
    unit: 'percent',
    range: { min: 0.1, max: 1 },
  },
];

export function describeThreshold(key: keyof AlertThresholds, value: number): string {
  const threshold = THRESHOLDS.find((t) => t.key === key);
  return threshold?.unit === 'percent' ? formatPercent(value) : formatHours(value);
}

// ---- Contact and monitoring period ---------------------------------------------------

export interface DetailsDraft {
  fullName: string;
  phone: string;
  monitoringDays: string;
}

export type DetailsErrors = Partial<Record<keyof DetailsDraft, string>>;

export function detailsDraft(
  patient: Pick<PatientDetail, 'fullName' | 'phone' | 'monitoringDays'>,
): DetailsDraft {
  return {
    fullName: patient.fullName,
    phone: patient.phone,
    monitoringDays: String(patient.monitoringDays),
  };
}

/**
 * The fewest monitoring days allowed: monitoring can't be shortened to before
 * today. Null when it can't change at all, because it has ended.
 */
export function minimumMonitoringDays(
  patient: Pick<PatientDetail, 'status' | 'enrolledAt' | 'monitoringDays' | 'monitoringEndsAt'>,
  now: Date,
): number | null {
  if (patient.status === 'ended') return null;
  const progress = monitoringProgress(patient, now);
  return Math.max(MONITORING_DAYS_RANGE.min, progress?.day ?? MONITORING_DAYS_RANGE.min);
}

/** Check the details form, and return only what changed. */
export function checkDetails(
  draft: DetailsDraft,
  patient: Pick<
    PatientDetail,
    'fullName' | 'phone' | 'status' | 'enrolledAt' | 'monitoringDays' | 'monitoringEndsAt'
  >,
  now: Date,
): { ok: true; update: PatientUpdate } | { ok: false; errors: DetailsErrors } {
  const errors: DetailsErrors = {};
  const update: PatientUpdate = {};

  const fullName = checkFullName(draft.fullName);
  if (!fullName.ok) errors.fullName = fullName.error;
  else if (fullName.value !== patient.fullName) update.fullName = fullName.value;

  const phone = checkPhone(draft.phone);
  if (!phone.ok) errors.phone = phone.error;
  else if (phone.value !== patient.phone) update.phone = phone.value;

  const minimum = minimumMonitoringDays(patient, now);
  if (minimum !== null) {
    const days = checkWholeNumber(
      draft.monitoringDays,
      { min: minimum, max: MONITORING_DAYS_RANGE.max },
      minimum > MONITORING_DAYS_RANGE.min
        ? `Enter ${minimum} to ${MONITORING_DAYS_RANGE.max} days: they're on day ${minimum} already.`
        : `Enter ${MONITORING_DAYS_RANGE.min} to ${MONITORING_DAYS_RANGE.max} days.`,
    );
    if (!days.ok) errors.monitoringDays = days.error;
    else if (days.value !== patient.monitoringDays) update.monitoringDays = days.value;
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, update };
}

// ---- Watch and alerts ------------------------------------------------------------

export interface CarePlanDraft {
  watchWrist: Wrist | '';
  /** As typed: hours as "1.5", shares as percent "20". */
  thresholds: Record<keyof AlertThresholds, string>;
}

export type CarePlanErrors = Partial<Record<'watchWrist' | keyof AlertThresholds, string>>;

const toTyped = (unit: 'hours' | 'percent', value: number) =>
  unit === 'percent' ? String(Math.round(value * 100)) : String(value);

export function carePlanDraft(plan: CarePlan): CarePlanDraft {
  const thresholds = Object.fromEntries(
    THRESHOLDS.map((t) => [t.key, toTyped(t.unit, plan.alertThresholds[t.key])]),
  ) as CarePlanDraft['thresholds'];
  return { watchWrist: plan.watchWrist ?? '', thresholds };
}

export function checkCarePlan(
  draft: CarePlanDraft,
): { ok: true; update: CarePlanUpdate } | { ok: false; errors: CarePlanErrors } {
  const errors: CarePlanErrors = {};
  const values: Partial<AlertThresholds> = {};

  if (draft.watchWrist === '') errors.watchWrist = 'Choose the wrist the watch is worn on.';

  for (const t of THRESHOLDS) {
    const percent = t.unit === 'percent';
    // Shares are typed as percent; rounded, since 0.05 * 100 isn't exactly 5.
    const shown = percent
      ? { min: Math.round(t.range.min * 100), max: Math.round(t.range.max * 100) }
      : t.range;
    const check = checkNumber(
      draft.thresholds[t.key],
      shown,
      percent
        ? `Enter ${shown.min} to ${shown.max} percent.`
        : `Enter ${shown.min} to ${shown.max} hours.`,
    );
    if (!check.ok) errors[t.key] = check.error;
    else values[t.key] = percent ? check.value / 100 : check.value;
  }

  if (Object.keys(errors).length > 0 || draft.watchWrist === '') return { ok: false, errors };
  return {
    ok: true,
    update: { watchWrist: draft.watchWrist, alertThresholds: values as AlertThresholds },
  };
}
