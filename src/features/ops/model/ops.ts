/*
 * The admin area's Monitoring page: the scoring model, the data it reads, and every system alert.
 * The portal's own types, mapped from the Backend's /v1/admin/monitoring/* (../api/opsApi.ts).
 * Nothing here names a patient: the numbers are nightly, for groups of 5 or more.
 */

export interface EngineStatus {
  reachable: boolean;
  ready: boolean;
  modelId: string | null;
  version: number | null;
  candidate: string | null;
  labels: string[];
  loadedAt: Date | null;
  previousVersion: number | null;
  lastError: string | null;
}

export interface DriftStatus {
  /** False when the release has no prediction reference, so drift isn't checked at all. */
  checked: boolean;
  latestNight: string | null;
  latestPsi: number | null;
  nightsOver: number;
  nightsNeeded: number;
  limit: number;
}

export interface OpsStatus {
  modelId: string | null;
  engine: EngineStatus;
  scoring: { lastScoredAt: Date | null; hoursLast24h: number };
  drift: DriftStatus;
  alerts: { open: number; acknowledged: number };
}

/** One model_metrics row: one number about one night, for everyone or one group. */
export interface MetricRow {
  /** The night, as YYYY-MM-DD (a UTC day). */
  night: string;
  /** Null for numbers about the data rather than the model, like worn_hour_share. */
  modelId: string | null;
  name: string;
  /** "all", or a group like "sex=female" or "age_group=65+". */
  slice: string;
  value: number | null;
  count: number;
  details: Record<string, unknown> | null;
}

export interface ScoringHour {
  hour: Date;
  hoursScored: number;
}

export type AlertSource = 'monitoring' | 'ci' | 'drift';
export type AlertSeverity = 'critical' | 'warning' | 'info';

export interface SystemAlert {
  id: string;
  source: AlertSource;
  title: string;
  detail: string | null;
  severity: AlertSeverity;
  state: 'open' | 'closed';
  openedAt: Date;
  closedAt: Date | null;
  url: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: Date | null;
}

export interface BiasCheck {
  label: string;
  metric: string;
  column: string;
  gap: number | null;
  maxGap: number;
  worstGroup: string | null;
}

export interface Release {
  version: number;
  modelId: string;
  candidate: string | null;
  active: boolean;
  mlflowRunId: string | null;
  splitHash: string | null;
  driftReference: boolean;
  testHours: number | null;
  /** off_auc_per_patient, dyskinetic_auc_per_patient, any_tremor_auc_per_patient, asleep_auc: those it has. */
  headline: Partial<Record<HeadlineMetric, number>>;
  biasPassed: boolean | null;
  biasFailed: BiasCheck[];
}

export interface ReleaseList {
  family: string;
  activeVersion: number | null;
  mlflowUrl: string | null;
  releases: Release[];
}

export interface DriftReport {
  name: string;
  location: string;
  writtenAt: Date | null;
}

// ---------- Labels ----------

export const HEADLINE_METRICS = [
  'off_auc_per_patient',
  'dyskinetic_auc_per_patient',
  'any_tremor_auc_per_patient',
  'asleep_auc',
] as const;
export type HeadlineMetric = (typeof HEADLINE_METRICS)[number];

export const HEADLINE_LABELS: Record<HeadlineMetric, string> = {
  off_auc_per_patient: 'OFF, per patient',
  dyskinetic_auc_per_patient: 'Dyskinesia, per patient',
  any_tremor_auc_per_patient: 'Tremor, per patient',
  asleep_auc: 'Asleep',
};

export const SOURCE_LABELS: Record<AlertSource, string> = {
  monitoring: 'Services',
  ci: 'CI',
  drift: 'Drift',
};

/** The agreement metrics the Model tab can show, from the nightly job (app/model_metrics.py). */
export const AGREEMENT_METRICS = ['accuracy', 'off_recall', 'off_precision', 'brier'] as const;
export type AgreementMetric = (typeof AGREEMENT_METRICS)[number];

export const AGREEMENT_LABELS: Record<AgreementMetric, string> = {
  accuracy: 'Accuracy',
  off_recall: 'OFF recall',
  off_precision: 'OFF precision',
  brier: 'Brier score',
};

/** Lower is better only for the Brier score. */
export const LOWER_IS_BETTER: ReadonlySet<string> = new Set(['brier']);

export type SliceGroup = 'all' | 'sex' | 'age';

/** The groups the nightly job writes (Backend app/model_metrics.py AGE_GROUPS), in order. */
export const SLICES: Record<SliceGroup, readonly (readonly [slice: string, label: string])[]> = {
  all: [['all', 'All patients']],
  sex: [
    ['sex=female', 'Female'],
    ['sex=male', 'Male'],
  ],
  age: [
    ['age_group=<55', 'Under 55'],
    ['age_group=55-64', '55 to 64'],
    ['age_group=65+', '65 and over'],
  ],
};

/** The 7 wrist features the drift check follows (shift_<feature>). */
export const WRIST_FEATURES = [
  'move_mean',
  'move_std',
  'move_p95',
  'still_fraction',
  'tremor_mean',
  'tremor_p95',
  'tremor_ratio',
] as const;

// ---------- Reading the nightly rows ----------

export interface NightValue {
  night: string;
  value: number | null;
  count: number;
}

/** Every night in the rows, oldest first, so all series share one axis. */
export function nightsIn(rows: readonly MetricRow[]): string[] {
  return [...new Set(rows.map((r) => r.night))].sort();
}

/** One metric for one slice, a value for each night (null where the night has none). */
export function seriesOf(
  rows: readonly MetricRow[],
  name: string,
  slice = 'all',
  nights = nightsIn(rows),
): NightValue[] {
  const byNight = new Map(
    rows.filter((r) => r.name === name && r.slice === slice).map((r) => [r.night, r]),
  );
  return nights.map((night) => {
    const row = byNight.get(night);
    return { night, value: row?.value ?? null, count: row?.count ?? 0 };
  });
}

function mean(values: readonly NightValue[]): number | null {
  const known = values.map((v) => v.value).filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export interface WeekChange {
  /** Mean of the last 7 nights with a value. */
  now: number | null;
  /** Mean of the 7 nights before those. */
  before: number | null;
  /** now − before, or null without both. */
  change: number | null;
}

/** The last 7 nights against the 7 before, for a headline number. */
export function weekChange(values: readonly NightValue[]): WeekChange {
  const recent = values.slice(-7);
  const earlier = values.slice(-14, -7);
  const now = mean(recent);
  const before = mean(earlier);
  return { now, before, change: now !== null && before !== null ? now - before : null };
}

/** The sum of a count metric over the last 7 nights (e.g. check-in pairs). */
export function lastWeekTotal(values: readonly NightValue[]): number {
  return values.slice(-7).reduce((sum, v) => sum + (v.value ?? 0), 0);
}

/** "2026-12-01" as a date at UTC midnight, for labels. */
export function nightDate(night: string): Date {
  return new Date(`${night}T00:00:00Z`);
}

/** The confusion matrix the nightly off_recall row keeps in its details, if any. */
export interface Confusion {
  truePositive: number;
  falsePositive: number;
  falseNegative: number;
  trueNegative: number;
}

/**
 * The OFF / not OFF confusion matrix over the last nights, summed from the checkin_pairs rows'
 * details ({cutoff, tp, fp, fn, tn}, Backend app/model_metrics.py agreement). Null with none.
 */
export function confusionOf(
  rows: readonly MetricRow[],
  nights = 7,
): (Confusion & { cutoff: number | null }) | null {
  const pairs = rows
    .filter((r) => r.name === 'checkin_pairs' && r.slice === 'all' && r.details)
    .sort((a, b) => a.night.localeCompare(b.night))
    .slice(-nights);
  if (!pairs.length) return null;
  const sum = { truePositive: 0, falsePositive: 0, falseNegative: 0, trueNegative: 0 };
  let cutoff: number | null = null;
  for (const row of pairs) {
    const d = row.details as Record<string, unknown>;
    const n = (k: string) => (typeof d[k] === 'number' ? (d[k] as number) : 0);
    sum.truePositive += n('tp');
    sum.falsePositive += n('fp');
    sum.falseNegative += n('fn');
    sum.trueNegative += n('tn');
    if (typeof d.cutoff === 'number') cutoff = d.cutoff;
  }
  return { ...sum, cutoff };
}

/** Patients behind a night's scored hours (the predictions row's details.patients). */
export function patientsPerNight(
  rows: readonly MetricRow[],
  nights = nightsIn(rows),
): NightValue[] {
  const byNight = new Map(
    rows.filter((r) => r.name === 'predictions' && r.slice === 'all').map((r) => [r.night, r]),
  );
  return nights.map((night) => {
    const p = byNight.get(night)?.details?.patients;
    return { night, value: typeof p === 'number' ? p : null, count: 0 };
  });
}

/** The status strip's word for the drift check. */
export function driftSummary(drift: DriftStatus): {
  tone: 'ok' | 'warn' | 'bad' | 'off';
  text: string;
} {
  if (!drift.checked) return { tone: 'off', text: 'Not checked' };
  if (drift.latestPsi === null) return { tone: 'ok', text: 'No data yet' };
  if (drift.nightsOver >= drift.nightsNeeded) return { tone: 'bad', text: 'Retrain requested' };
  if (drift.nightsOver > 0)
    return { tone: 'warn', text: `${drift.nightsOver} of ${drift.nightsNeeded} nights` };
  return { tone: 'ok', text: 'Steady' };
}
