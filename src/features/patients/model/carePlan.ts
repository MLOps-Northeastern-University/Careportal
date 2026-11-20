import { formatHours, formatPercent } from '@/lib/format';
import { MONITORING_DAYS_RANGE } from './enrollment';
import { monitoringProgress } from './monitoringPeriod';
import {
  fromDbsChoice,
  fromSideChoice,
  toDbsChoice,
  toSideChoice,
  type DbsChoice,
  type SideChoice,
} from './parkinsons';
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

/** What staff can correct or add about a patient. Only what changed is sent. */
export type PatientUpdate = Partial<
  Pick<PatientDetail, 'fullName' | 'phone' | 'monitoringDays' | 'affectedSide' | 'dbs'>
>;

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
  affectedSide: SideChoice;
  dbs: DbsChoice;
}

export type DetailsErrors = Partial<Record<keyof DetailsDraft, string>>;

export function detailsDraft(
  patient: Pick<PatientDetail, 'fullName' | 'phone' | 'monitoringDays' | 'affectedSide' | 'dbs'>,
): DetailsDraft {
  return {
    fullName: patient.fullName,
    phone: patient.phone,
    monitoringDays: String(patient.monitoringDays),
    affectedSide: toSideChoice(patient.affectedSide),
    dbs: toDbsChoice(patient.dbs),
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
    | 'fullName'
    | 'phone'
    | 'status'
    | 'enrolledAt'
    | 'monitoringDays'
    | 'monitoringEndsAt'
    | 'affectedSide'
    | 'dbs'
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

  const affectedSide = fromSideChoice(draft.affectedSide);
  if (affectedSide !== patient.affectedSide) update.affectedSide = affectedSide;
  const dbs = fromDbsChoice(draft.dbs);
  if (dbs !== patient.dbs) update.dbs = dbs;

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, update };
}

// ---- Alert thresholds, as typed -------------------------------------------------------

/** As typed: hours as "1.5", shares as percent "20". Shared with the clinic's settings. */
export type ThresholdsDraft = Record<keyof AlertThresholds, string>;
export type ThresholdErrors = Partial<Record<keyof AlertThresholds, string>>;

export function thresholdsDraft(thresholds: AlertThresholds): ThresholdsDraft {
  return Object.fromEntries(
    THRESHOLDS.map((t) => [
      t.key,
      t.unit === 'percent'
        ? String(Math.round(thresholds[t.key] * 100))
        : String(thresholds[t.key]),
    ]),
  ) as ThresholdsDraft;
}

export function checkThresholds(
  draft: ThresholdsDraft,
): { ok: true; thresholds: AlertThresholds } | { ok: false; errors: ThresholdErrors } {
  const errors: ThresholdErrors = {};
  const values: Partial<AlertThresholds> = {};
  for (const t of THRESHOLDS) {
    const percent = t.unit === 'percent';
    // Shares are typed as percent; rounded, since 0.05 * 100 isn't exactly 5.
    const shown = percent
      ? { min: Math.round(t.range.min * 100), max: Math.round(t.range.max * 100) }
      : t.range;
    const check = checkNumber(
      draft[t.key],
      shown,
      percent
        ? `Enter ${shown.min} to ${shown.max} percent.`
        : `Enter ${shown.min} to ${shown.max} hours.`,
    );
    if (!check.ok) errors[t.key] = check.error;
    else values[t.key] = percent ? check.value / 100 : check.value;
  }
  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, thresholds: values as AlertThresholds };
}

// ---- Watch and alerts ------------------------------------------------------------

export interface CarePlanDraft {
  watchWrist: Wrist | '';
  thresholds: ThresholdsDraft;
}

export type CarePlanErrors = ThresholdErrors & { watchWrist?: string };

export function carePlanDraft(plan: CarePlan): CarePlanDraft {
  return { watchWrist: plan.watchWrist ?? '', thresholds: thresholdsDraft(plan.alertThresholds) };
}

export function checkCarePlan(
  draft: CarePlanDraft,
): { ok: true; update: CarePlanUpdate } | { ok: false; errors: CarePlanErrors } {
  const thresholds = checkThresholds(draft.thresholds);
  const errors: CarePlanErrors = thresholds.ok ? {} : { ...thresholds.errors };
  if (draft.watchWrist === '') errors.watchWrist = 'Choose the wrist the watch is worn on.';

  if (!thresholds.ok || draft.watchWrist === '') return { ok: false, errors };
  return {
    ok: true,
    update: { watchWrist: draft.watchWrist, alertThresholds: thresholds.thresholds },
  };
}
