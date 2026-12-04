import { describe, expect, it } from 'vitest';
import {
  balancedAccuracy,
  classMatrixOf,
  confusionOf,
  driftSummary,
  lastWeekTotal,
  nightsIn,
  patientsPerNight,
  seriesOf,
  weekChange,
  worstDriftOutput,
  type DriftOutput,
  type DriftStatus,
  type MetricRow,
} from './ops';

function row(
  night: string,
  name: string,
  value: number | null,
  extra: Partial<MetricRow> = {},
): MetricRow {
  return { night, modelId: 'm', name, slice: 'all', value, count: 10, details: null, ...extra };
}

const nights = (n: number) =>
  Array.from({ length: n }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);

describe('reading the nightly rows', () => {
  it('lines every series up on the same nights, with gaps where a night has none', () => {
    const rows = [
      row('2026-11-02', 'accuracy', 0.7),
      row('2026-11-01', 'accuracy', 0.6),
      row('2026-11-03', 'brier', 0.2),
      row('2026-11-01', 'accuracy', 0.9, { slice: 'sex=female' }),
    ];
    expect(nightsIn(rows)).toEqual(['2026-11-01', '2026-11-02', '2026-11-03']);
    expect(seriesOf(rows, 'accuracy').map((v) => v.value)).toEqual([0.6, 0.7, null]);
    expect(seriesOf(rows, 'accuracy', 'sex=female').map((v) => v.value)).toEqual([0.9, null, null]);
  });

  it('compares the last 7 nights with the 7 before, skipping nights with no value', () => {
    const rows = nights(14).map((n, i) => row(n, 'accuracy', i < 7 ? 0.6 : i === 13 ? null : 0.7));
    const change = weekChange(seriesOf(rows, 'accuracy'));
    expect(change.now).toBeCloseTo(0.7);
    expect(change.before).toBeCloseTo(0.6);
    expect(change.change).toBeCloseTo(0.1);
    expect(weekChange(seriesOf(rows.slice(0, 5), 'accuracy')).change).toBeNull();
    expect(
      lastWeekTotal(
        seriesOf(
          nights(9).map((n) => row(n, 'checkin_pairs', 10)),
          'checkin_pairs',
        ),
      ),
    ).toBe(70);
  });

  it('sums the confusion matrix from the check-in pairs of the last 7 nights', () => {
    const rows = nights(9).map((n) =>
      row(n, 'checkin_pairs', 10, {
        details: { cutoff: 0.5, tp: 2, fp: 1, fn: 3, tn: 4, patients: 6 },
      }),
    );
    expect(confusionOf(rows)).toEqual({
      truePositive: 14,
      falsePositive: 7,
      falseNegative: 21,
      trueNegative: 28,
      cutoff: 0.5,
    });
    expect(confusionOf([row('2026-11-01', 'accuracy', 0.7)])).toBeNull();
  });

  it('reads how many patients each night scored, from the predictions row', () => {
    const rows = [
      row('2026-11-01', 'predictions', 400, { details: { patients: 9 } }),
      row('2026-11-02', 'accuracy', 0.7),
    ];
    expect(patientsPerNight(rows).map((v) => v.value)).toEqual([9, null]);
  });

  it('sums the 3-by-3 tables of the last 7 nights, and scores each answer the same', () => {
    const matrix = [
      [3, 1, 0],
      [2, 6, 0],
      [0, 1, 1],
    ];
    const rows = nights(9).map((n) =>
      row(n, 'state_balanced_accuracy', 0.6, {
        details: { classes: ['off', 'on', 'dyskinetic'], matrix, patients: 6 },
      }),
    );
    rows.push(
      row('2026-11-09', 'state_balanced_accuracy', 0.5, {
        slice: 'dbs=yes',
        details: {
          classes: ['off', 'on', 'dyskinetic'],
          matrix: [
            [100, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
          ],
        },
      }),
    );
    const table = classMatrixOf(rows, 'state_balanced_accuracy')!;
    expect(table.classes).toEqual(['off', 'on', 'dyskinetic']);
    expect(table.matrix).toEqual([
      [21, 7, 0],
      [14, 42, 0],
      [0, 7, 7],
    ]);
    expect(table.total).toBe(98);
    // (3/4 + 6/8 + 1/2) / 3
    expect(table.balancedAccuracy).toBeCloseTo(2 / 3);
    expect(classMatrixOf(rows, 'tremor_balanced_accuracy')).toBeNull();
    expect(
      classMatrixOf(
        [
          row('2026-11-01', 'tremor_balanced_accuracy', 0.5, {
            details: { classes: ['none'], matrix: [[1, 2]] },
          }),
        ],
        'tremor_balanced_accuracy',
      ),
    ).toBeNull();
  });

  it('leaves out answers nobody gave from the balanced accuracy', () => {
    expect(
      balancedAccuracy([
        [4, 0, 0],
        [0, 0, 0],
        [1, 0, 1],
      ]),
    ).toBeCloseTo(0.75);
    expect(
      balancedAccuracy([
        [0, 0],
        [0, 0],
      ]),
    ).toBeNull();
  });
});

describe('the drift light', () => {
  const drift = (over: Partial<DriftStatus>): DriftStatus => ({
    checked: true,
    latestNight: '2026-11-30',
    latestPsi: 0.1,
    nightsOver: 0,
    nightsNeeded: 3,
    limit: 0.25,
    outputs: [],
    ...over,
  });
  const output = (o: string, latestPsi: number | null, nightsOver = 0): DriftOutput => ({
    output: o,
    metric: `psi_${o}`,
    checked: true,
    latestNight: '2026-11-30',
    latestPsi,
    nightsOver,
  });

  it('says how close the rule is, and when it can’t be checked at all', () => {
    expect(driftSummary(drift({}))).toEqual({ tone: 'ok', text: 'Steady' });
    expect(driftSummary(drift({ nightsOver: 2, latestPsi: 0.3 }))).toEqual({
      tone: 'warn',
      text: 'P(OFF): 2 of 3 nights',
    });
    expect(driftSummary(drift({ nightsOver: 3, latestPsi: 0.3 }))).toEqual({
      tone: 'bad',
      text: 'P(OFF): retrain requested',
    });
    expect(driftSummary(drift({ latestPsi: null })).text).toBe('No data yet');
    expect(driftSummary(drift({ checked: false }))).toEqual({ tone: 'off', text: 'Not checked' });
  });

  it('follows whichever output is closest to the rule', () => {
    const outputs = [
      output('p_off', 0.31, 1),
      output('p_dyskinetic', 0.05),
      output('p_any_tremor', 0.27, 2),
    ];
    expect(worstDriftOutput(drift({ outputs }))?.output).toBe('p_any_tremor');
    expect(driftSummary(drift({ outputs }))).toEqual({
      tone: 'warn',
      text: 'P(any tremor): 2 of 3 nights',
    });
    // No night over: the highest PSI is the closest.
    const quiet = [
      output('p_off', 0.08),
      output('p_dyskinetic', 0.12),
      output('p_any_tremor', null),
    ];
    expect(worstDriftOutput(drift({ outputs: quiet }))?.output).toBe('p_dyskinetic');
    expect(driftSummary(drift({ outputs: quiet })).text).toBe('Steady');
    // An output the release can't check doesn't count.
    const unchecked = [
      output('p_off', 0.08),
      { ...output('p_any_tremor', 0.4, 3), checked: false },
    ];
    expect(worstDriftOutput(drift({ outputs: unchecked }))?.output).toBe('p_off');
    expect(worstDriftOutput(drift({ outputs: [output('p_off', null)] }))).toBeNull();
  });
});
