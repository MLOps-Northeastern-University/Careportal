import type { BackendSchemas } from '@/api/schemas';

/*
 * Synthetic monitoring data for the fake API: what the Backend's nightly job, the engine and the
 * registry would give for a month of a small clinic. Made-up numbers, real shapes. The last few
 * nights drift upwards, so the drift rule and its alert have something to show.
 */

type Row = BackendSchemas['MetricRow'];
type Alert = BackendSchemas['SystemAlertOut'];

const MODEL = 'parkinsons-risk-v1';
const DAY = 86_400_000;

/** A small seeded generator, so the fake data is the same on every load. */
function generator(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v));
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const SLICE_SHIFTS: [slice: string, shift: number][] = [
  ['sex=female', -0.01],
  ['sex=male', 0.012],
  ['age_group=<55', 0.02],
  ['age_group=55-64', 0],
  ['age_group=65+', -0.035],
];
/** DBS groups: written for every metric, from their own generator so the rest stays as it was. */
export const DBS_SHIFTS: [slice: string, shift: number][] = [
  ['dbs=yes', -0.025],
  ['dbs=no', 0.01],
];

/**
 * A check-in-by-model table: each check-in answer's hours, the share the model got right, and
 * where its misses go (the share of the misses each other column takes).
 */
function classMatrix(
  told: number[],
  right: number[],
  misses: number[][],
  rand: () => number,
): number[][] {
  return told.map((n, i) => {
    const hit = Math.round(n * clamp(right[i]! + (rand() - 0.5) * 0.08));
    const [first, second] = [0, 1, 2].filter((j) => j !== i) as [number, number];
    const row = [0, 0, 0];
    row[i] = hit;
    row[second] = Math.round((n - hit) * misses[i]![second]!);
    row[first] = n - hit - row[second];
    return row;
  });
}

function balanced(matrix: number[][]): number | null {
  const shares = matrix
    .map((row, i) => {
      const n = row.reduce((a, b) => a + b, 0);
      return n ? row[i]! / n : null;
    })
    .filter((v): v is number => v !== null);
  return shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : null;
}

// Where each answer's misses go: OFF and dyskinetic misses mostly to ON; tremor to the next level.
const STATE_MISSES = [
  [0, 0.85, 0.15],
  [0.6, 0, 0.4],
  [0.2, 0.8, 0],
];
const TREMOR_MISSES = [
  [0, 0.85, 0.15],
  [0.7, 0, 0.3],
  [0.2, 0.8, 0],
];

const FEATURE_BASE: Record<string, number> = {
  move_mean: 0.04,
  move_std: 0.05,
  move_p95: 0.06,
  still_fraction: 0.03,
  tremor_mean: 0.07,
  tremor_p95: 0.08,
  tremor_ratio: 0.05,
};

/** 60 nights of rows ending last night. */
export function buildMetricRows(now = new Date()): Row[] {
  const rand = generator(7);
  const noise = (scale: number) => (rand() - 0.5) * 2 * scale;
  const rand2 = generator(13);
  const noise2 = (scale: number) => (rand2() - 0.5) * 2 * scale;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const rows: Row[] = [];
  const NIGHTS = 60;
  for (let i = 0; i < NIGHTS; i++) {
    const night = iso(new Date(today - (NIGHTS - i) * DAY));
    const late = Math.max(0, i - (NIGHTS - 9)) / 9;
    const add = (
      name: string,
      value: number | null,
      count: number,
      slice = 'all',
      model_id: string | null = MODEL,
      details: Row['details'] = null,
    ) => rows.push({ night, model_id, name, slice, value, count, details });

    const pairs = Math.round(70 + noise(18) + i * 0.4);
    const offShare = 0.35;
    const recall = clamp(0.69 - late * 0.09 + noise(0.05));
    const precision = clamp(0.62 - late * 0.04 + noise(0.05));
    const off = Math.round(pairs * offShare);
    const tp = Math.round(off * recall);
    const fp = Math.max(0, Math.round(tp / Math.max(precision, 0.05)) - tp);
    const fn = off - tp;
    const tn = Math.max(0, pairs - tp - fp - fn);
    const details = { cutoff: 0.5, tp, fp, fn, tn, patients: 9 + Math.round(i / 20) };
    add('checkin_pairs', pairs, pairs, 'all', MODEL, details);
    add('predictions', Math.round(410 + i * 2 + noise(40)), 0, 'all', MODEL, {
      patients: 9 + Math.round(i / 20),
    });
    add('accuracy', clamp(0.74 - late * 0.06 + noise(0.035)), pairs);
    add('off_recall', recall, tp + fn);
    add('off_precision', precision, tp + fp);
    add('brier', clamp(0.17 + late * 0.03 + noise(0.012)), pairs);
    for (const [slice, shift] of SLICE_SHIFTS) {
      const n = Math.round(pairs / 2.4);
      add('accuracy', clamp(0.74 + shift - late * 0.06 + noise(0.05)), n, slice);
      add('off_recall', clamp(0.69 + shift * 1.4 - late * 0.09 + noise(0.07)), n, slice);
      add('off_precision', clamp(0.62 + shift - late * 0.04 + noise(0.07)), n, slice);
      add('brier', clamp(0.17 - shift / 2 + late * 0.03 + noise(0.02)), n, slice);
    }
    // Everything below draws on its own generator, so the numbers above stay as they were.
    for (const [slice, shift] of DBS_SHIFTS) {
      const n = Math.round(pairs * (slice === 'dbs=yes' ? 0.35 : 0.65));
      add('accuracy', clamp(0.74 + shift - late * 0.06 + noise2(0.05)), n, slice);
      add('off_recall', clamp(0.69 + shift * 1.4 - late * 0.09 + noise2(0.07)), n, slice);
      add('off_precision', clamp(0.62 + shift - late * 0.04 + noise2(0.07)), n, slice);
      add('brier', clamp(0.17 - shift / 2 + late * 0.03 + noise2(0.02)), n, slice);
    }
    // Dyskinesia and tremor: the likeliest state and tremor level against the check-in answers.
    const threeWay = (slice: string, n: number, shift: number, patients: number) => {
      const toldOff = Math.round(n * offShare);
      const dyskinetic = Math.round(n * 0.15);
      const state = classMatrix(
        [toldOff, n - toldOff - dyskinetic, dyskinetic],
        [0.66 + shift - late * 0.08, 0.72 + shift, 0.5 + shift - late * 0.05],
        STATE_MISSES,
        rand2,
      );
      add('state_balanced_accuracy', balanced(state), n, slice, MODEL, {
        classes: ['off', 'on', 'dyskinetic'],
        matrix: state,
        patients,
      });
      const severe = Math.round(n * 0.12);
      const none = Math.round(n * 0.55);
      const tremor = classMatrix(
        [none, n - none - severe, severe],
        [0.72 + shift, 0.5 + shift - late * 0.1, 0.58 + shift - late * 0.08],
        TREMOR_MISSES,
        rand2,
      );
      add('tremor_balanced_accuracy', balanced(tremor), n, slice, MODEL, {
        classes: ['none', 'slight', 'severe'],
        matrix: tremor,
        patients,
      });
      const caughtDyskinetic = Math.round(
        dyskinetic * clamp(0.55 + shift - late * 0.05 + noise2(0.06)),
      );
      add(
        'dyskinetic_recall',
        dyskinetic ? caughtDyskinetic / dyskinetic : null,
        dyskinetic,
        slice,
        MODEL,
        { cutoff: 0.5, caught: caughtDyskinetic, told: dyskinetic, patients },
      );
      const anyTremor = n - none;
      const caughtTremor = Math.round(anyTremor * clamp(0.67 + shift - late * 0.08 + noise2(0.05)));
      add('tremor_recall', anyTremor ? caughtTremor / anyTremor : null, anyTremor, slice, MODEL, {
        cutoff: 0.5,
        caught: caughtTremor,
        told: anyTremor,
        patients,
      });
    };
    threeWay('all', pairs, 0, details.patients);
    for (const [slice, shift] of [...SLICE_SHIFTS, ...DBS_SHIFTS]) {
      const n = Math.round(
        pairs * (slice === 'dbs=yes' ? 0.35 : slice === 'dbs=no' ? 0.65 : 1 / 2.4),
      );
      threeWay(slice, n, shift, slice === 'dbs=yes' ? 5 : 6);
    }
    // Prediction drift: quiet for weeks, then two nights over the line.
    const k = NIGHTS - i;
    const psi =
      k > 10
        ? 0.05 + noise(0.03)
        : k > 2
          ? 0.1 + (10 - k) * 0.018 + noise(0.01)
          : 0.27 + (2 - k) * 0.025;
    add('psi_p_off', clamp(k === 3 ? 0.22 : psi), 400, 'all', MODEL, { patients: 10, limit: 0.25 });
    // P(dyskinesia) holds steady; P(any tremor) climbs toward the line over the last two weeks.
    add('psi_p_dyskinetic', clamp(0.05 + noise2(0.025)), 400, 'all', MODEL, {
      patients: 10,
      limit: 0.25,
    });
    const tremorPsi = k > 14 ? 0.06 + noise2(0.02) : 0.06 + (14 - k) * 0.013 + noise2(0.008);
    add('psi_p_any_tremor', clamp(tremorPsi), 400, 'all', MODEL, { patients: 10, limit: 0.25 });
    for (const [feature, base] of Object.entries(FEATURE_BASE)) {
      const tremorish = feature.startsWith('tremor') ? 0.22 : 0.06;
      add(`shift_${feature}`, clamp(base + late * tremorish + noise(0.02)), 380);
    }
    // Numbers about the data, not the model
    const dip = i % 7 === 5 ? 0.08 : 0;
    add('worn_hour_share', clamp(0.83 + noise(0.04) - dip), 200, 'all', null);
    add('usable_hour_share', clamp(0.77 + noise(0.04) - dip), 200, 'all', null);
    add(
      'chunk_delay_minutes_p95',
      clamp(6 + noise(2) + (i === NIGHTS - 12 ? 22 : 0), 0, 120),
      2400,
      'all',
      null,
      { p50: 2.5 },
    );
    add('wrist_hours', Math.round(150 + i + noise(14)), 0, 'all', null, { patients: 10 });
  }
  return rows;
}

/** Hours scored per hour, for the last hours (a three-hour gap early this morning). */
export function buildScoring(hours: number, now = new Date()): BackendSchemas['ScoringHour'][] {
  const rand = generator(11);
  const top = new Date(now);
  top.setUTCMinutes(0, 0, 0);
  return Array.from({ length: hours }, (_, i) => {
    const hour = new Date(top.getTime() - (hours - 1 - i) * 3_600_000);
    const gap = i >= hours - 6 && i < hours - 3;
    return { hour: hour.toISOString(), hours_scored: gap ? 0 : Math.round(9 + (rand() - 0.5) * 4) };
  });
}

function hoursAgo(now: Date, hours: number, minutes = 0) {
  return new Date(now.getTime() - hours * 3_600_000 - minutes * 60_000).toISOString();
}

export function buildAlerts(now = new Date()): Alert[] {
  const alert = (
    a: Omit<Alert, 'acknowledged_by' | 'acknowledged_at'> & Partial<Alert>,
  ): Alert => ({
    acknowledged_by: null,
    acknowledged_at: null,
    ...a,
  });
  return [
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a01',
      source: 'drift',
      title: 'psi_p_off over 0.25 for 2 nights',
      detail:
        '0.295 last night. 3 nights in a row, each with 5+ patients, write a drift report and ask for a retrain.',
      severity: 'warning',
      state: 'open',
      opened_at: hoursAgo(now, 26),
      closed_at: null,
      url: null,
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a02',
      source: 'ci',
      title: 'Model run: a candidate failed its gates',
      detail:
        'motor_causal_transformer · not released: its rank score didn\x27t beat v1\x27s (the release gate: a better rank score, no worse on the rest)',
      severity: 'warning',
      state: 'open',
      opened_at: hoursAgo(now, 9),
      closed_at: null,
      url: 'https://github.com/MLOps-Northeastern-University/MLModel/actions',
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a03',
      source: 'monitoring',
      title: 'Scoring stopped',
      detail: 'No successful score-hours for 3 hours · score-hours',
      severity: 'critical',
      state: 'closed',
      opened_at: hoursAgo(now, 6),
      closed_at: hoursAgo(now, 3),
      url: 'https://console.cloud.google.com/monitoring/alerting',
      acknowledged_by: 'Morgan Lee',
      acknowledged_at: hoursAgo(now, 5, 30),
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a04',
      source: 'monitoring',
      title: 'The inference engine is failing requests',
      detail: '5 or more 5xx answers in 5 minutes · engine',
      severity: 'critical',
      state: 'closed',
      opened_at: hoursAgo(now, 5, 40),
      closed_at: hoursAgo(now, 4, 41),
      url: 'https://console.cloud.google.com/monitoring/alerting',
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a05',
      source: 'monitoring',
      title: 'A Backend job failed',
      detail: "A job's run failed · score-hours",
      severity: 'critical',
      state: 'closed',
      opened_at: hoursAgo(now, 5, 10),
      closed_at: hoursAgo(now, 3, 12),
      url: 'https://console.cloud.google.com/monitoring/alerting',
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a06',
      source: 'ci',
      title: 'Backend deploy failed',
      detail: 'Deploy workflow · the smoke test answered 503',
      severity: 'warning',
      state: 'closed',
      opened_at: hoursAgo(now, 75),
      closed_at: hoursAgo(now, 74, 22),
      url: 'https://github.com/MLOps-Northeastern-University/Backend/actions',
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a07',
      source: 'monitoring',
      title: 'The API is failing requests',
      detail: '5 or more 5xx answers in 5 minutes · api',
      severity: 'critical',
      state: 'closed',
      opened_at: hoursAgo(now, 100),
      closed_at: hoursAgo(now, 99, 41),
      url: 'https://console.cloud.google.com/monitoring/alerting',
    }),
    alert({
      id: '5e0b1a6c-0d1a-4c4b-9a77-0f1b6d2c0a08',
      source: 'ci',
      title: 'Model run finished: v1 released',
      detail: 'window_logistic passed every gate',
      severity: 'info',
      state: 'closed',
      opened_at: hoursAgo(now, 24 * 16),
      closed_at: hoursAgo(now, 24 * 16),
      url: 'https://github.com/MLOps-Northeastern-University/MLModel/actions',
    }),
  ];
}

export const FAKE_RELEASES: BackendSchemas['ReleaseList'] = {
  family: 'parkinsons-risk',
  active_version: 1,
  mlflow_url: null,
  releases: [
    {
      version: 2,
      model_id: 'parkinsons-risk-v2',
      candidate: 'motor_causal_transformer',
      active: false,
      mlflow_run_id: '9e41a07b2d1546a1b0c4f3e2a1d9c8b7',
      split_hash: '1c7775ff55edc721',
      runs_on: 'server',
      drift_reference: true,
      test_hours: 1116,
      headline: {
        off_auc_per_patient: 0.551,
        dyskinetic_auc_per_patient: 0.64,
        any_tremor_auc_per_patient: 0.63,
        asleep_auc: 0.93,
      },
      bias_passed: true,
      bias_failed: [],
    },
    {
      version: 1,
      model_id: 'parkinsons-risk-v1',
      candidate: 'window_logistic',
      active: true,
      mlflow_run_id: 'c71210cc28f446d6b8a9e9433b632674',
      split_hash: '1c7775ff55edc721',
      runs_on: 'server',
      drift_reference: true,
      test_hours: 1116,
      headline: {
        off_auc_per_patient: 0.574,
        dyskinetic_auc_per_patient: 0.565,
        any_tremor_auc_per_patient: 0.664,
        asleep_auc: 0.935,
      },
      bias_passed: false,
      bias_failed: [
        {
          label: 'sleep_now',
          metric: 'asleep_auc',
          column: 'dbs',
          gap: 0.19,
          max_gap: 0.15,
          worst_group: 'yes',
          status: 'fail',
        },
      ],
    },
  ],
};

export const FAKE_ENGINE: BackendSchemas['EngineStatus'] = {
  reachable: true,
  ready: true,
  model_id: MODEL,
  version: 1,
  candidate: 'window_logistic',
  labels: [
    'sleep_now',
    'sleep_next_hour',
    'state_now',
    'state_next_hour',
    'tremor_now',
    'tremor_next_hour',
  ],
  loaded_at: null,
  previous_version: null,
  last_check: null,
  last_error: null,
};

export const FAKE_MODEL_ID = MODEL;
