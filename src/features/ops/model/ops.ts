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

/** One output's drift: P(OFF), P(dyskinetic) or P(any tremor). */
export interface DriftOutput {
  /** "p_off", "p_dyskinetic" or "p_any_tremor". */
  output: string;
  /** The nightly row it reads, e.g. "psi_p_off". */
  metric: string;
  checked: boolean;
  latestNight: string | null;
  latestPsi: number | null;
  nightsOver: number;
}

export interface DriftStatus {
  /** False when the release has no prediction reference, so drift isn't checked at all. */
  checked: boolean;
  /** The top-level numbers are P(OFF)'s; outputs has all three (P(OFF) first). */
  latestNight: string | null;
  latestPsi: number | null;
  nightsOver: number;
  nightsNeeded: number;
  limit: number;
  outputs: DriftOutput[];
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
export const AGREEMENT_METRICS = [
  'accuracy',
  'off_recall',
  'off_precision',
  'brier',
  'dyskinetic_recall',
  'tremor_recall',
  'state_balanced_accuracy',
  'tremor_balanced_accuracy',
] as const;
export type AgreementMetric = (typeof AGREEMENT_METRICS)[number];

export const AGREEMENT_LABELS: Record<AgreementMetric, string> = {
  accuracy: 'Accuracy',
  off_recall: 'OFF recall',
  off_precision: 'OFF precision',
  brier: 'Brier score',
  dyskinetic_recall: 'Dyskinesia recall',
  tremor_recall: 'Tremor recall',
  state_balanced_accuracy: 'State balanced accuracy',
  tremor_balanced_accuracy: 'Tremor balanced accuracy',
};

/** The model outputs the drift check follows (metric psi_<output>), in the Backend's order. */
export const DRIFT_OUTPUTS = [
  ['p_off', 'psi_p_off', 'P(OFF)'],
  ['p_dyskinetic', 'psi_p_dyskinetic', 'P(dyskinesia)'],
  ['p_any_tremor', 'psi_p_any_tremor', 'P(any tremor)'],
] as const;

export const DRIFT_METRICS: readonly string[] = DRIFT_OUTPUTS.map(([, metric]) => metric);

/** "p_any_tremor" (or "psi_p_any_tremor") → "P(any tremor)"; an unknown one keeps its name. */
export function driftOutputLabel(output: string): string {
  return DRIFT_OUTPUTS.find(([o, m]) => o === output || m === output)?.[2] ?? output;
}

/** The answers of a 3-way check-in question, as the nightly matrices name them. */
export const CLASS_LABELS: Record<string, string> = {
  off: 'OFF',
  on: 'ON',
  dyskinetic: 'Dyskinetic',
  none: 'None',
  slight: 'Slight',
  severe: 'Severe',
};

/** Lower is better only for the Brier score. */
export const LOWER_IS_BETTER: ReadonlySet<string> = new Set(['brier']);

export type SliceGroup = 'all' | 'sex' | 'age' | 'dbs';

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
  dbs: [
    ['dbs=yes', 'DBS'],
    ['dbs=no', 'No DBS'],
  ],
};

/** How a chart's label names each way of grouping the patients. */
export const SLICE_GROUP_NAMES: Record<SliceGroup, string> = {
  all: 'all patients',
  sex: 'sex',
  age: 'age group',
  dbs: 'DBS',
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

/** Check-in answers (rows) against the model's likeliest answer (columns), summed over nights. */
export interface ClassMatrix {
  classes: string[];
  matrix: number[][];
  /** Hours in the table. */
  total: number;
  balancedAccuracy: number | null;
}

/**
 * Each answer counts the same: the mean, over the check-in answers given at all, of the share
 * the model got right. Null when the table is empty.
 */
export function balancedAccuracy(matrix: readonly (readonly number[])[]): number | null {
  const shares = matrix
    .map((row, i) => {
      const told = row.reduce((a, b) => a + b, 0);
      return told > 0 ? (row[i] ?? 0) / told : null;
    })
    .filter((v): v is number => v !== null);
  return shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
}

function isSquare(m: unknown, size: number): m is number[][] {
  return (
    Array.isArray(m) &&
    m.length === size &&
    m.every((r) => Array.isArray(r) && r.length === size && r.every((n) => typeof n === 'number'))
  );
}

/**
 * The OFF / ON / dyskinetic (state_balanced_accuracy) or tremor (tremor_balanced_accuracy) table
 * over the last nights, summed from the rows' details ({classes, matrix}, slice "all"). Null
 * when no night has one.
 */
export function classMatrixOf(
  rows: readonly MetricRow[],
  name: 'state_balanced_accuracy' | 'tremor_balanced_accuracy',
  nights = 7,
): ClassMatrix | null {
  const shown = rows
    .filter((r) => r.name === name && r.slice === 'all' && r.details)
    .filter((r) => {
      const classes = r.details!.classes;
      return Array.isArray(classes) && isSquare(r.details!.matrix, classes.length);
    })
    .sort((a, b) => a.night.localeCompare(b.night))
    .slice(-nights);
  const first = shown[0];
  if (!first) return null;
  const classes = (first.details!.classes as unknown[]).map(String);
  const matrix = classes.map(() => classes.map(() => 0));
  for (const row of shown) {
    const m = row.details!.matrix as number[][];
    if (m.length !== classes.length) continue;
    m.forEach((r, i) => r.forEach((n, j) => (matrix[i]![j]! += n)));
  }
  const total = matrix.flat().reduce((a, b) => a + b, 0);
  return { classes, matrix, total, balancedAccuracy: balancedAccuracy(matrix) };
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

/**
 * The output closest to the retrain rule: the most nights in a row over the limit, then the
 * highest latest PSI. Without outputs (an older Backend), P(OFF) from the top-level fields.
 * Null when no checked output has a night yet.
 */
export function worstDriftOutput(drift: DriftStatus): DriftOutput | null {
  const outputs: DriftOutput[] = drift.outputs.length
    ? drift.outputs
    : [
        {
          output: 'p_off',
          metric: 'psi_p_off',
          checked: drift.checked,
          latestNight: drift.latestNight,
          latestPsi: drift.latestPsi,
          nightsOver: drift.nightsOver,
        },
      ];
  let worst: DriftOutput | null = null;
  for (const o of outputs) {
    if (!o.checked || o.latestPsi === null) continue;
    if (
      !worst ||
      o.nightsOver > worst.nightsOver ||
      (o.nightsOver === worst.nightsOver && o.latestPsi > (worst.latestPsi ?? 0))
    )
      worst = o;
  }
  return worst;
}

/** The status strip's word for the drift check, about the output closest to the rule. */
export function driftSummary(drift: DriftStatus): {
  tone: 'ok' | 'warn' | 'bad' | 'off';
  text: string;
} {
  if (!drift.checked) return { tone: 'off', text: 'Not checked' };
  const worst = worstDriftOutput(drift);
  if (!worst) return { tone: 'ok', text: 'No data yet' };
  const label = driftOutputLabel(worst.output);
  if (worst.nightsOver >= drift.nightsNeeded)
    return { tone: 'bad', text: `${label}: retrain requested` };
  if (worst.nightsOver > 0)
    return {
      tone: 'warn',
      text: `${label}: ${worst.nightsOver} of ${drift.nightsNeeded} nights`,
    };
  return { tone: 'ok', text: 'Steady' };
}
