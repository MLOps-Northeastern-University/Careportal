import { describe, expect, it } from 'vitest';
import {
  confusionOf,
  driftSummary,
  lastWeekTotal,
  nightsIn,
  patientsPerNight,
  seriesOf,
  weekChange,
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
});

describe('the drift light', () => {
  const drift = (over: Partial<DriftStatus>): DriftStatus => ({
    checked: true,
    latestNight: '2026-11-30',
    latestPsi: 0.1,
    nightsOver: 0,
    nightsNeeded: 3,
    limit: 0.25,
    ...over,
  });

  it('says how close the rule is, and when it can’t be checked at all', () => {
    expect(driftSummary(drift({}))).toEqual({ tone: 'ok', text: 'Steady' });
    expect(driftSummary(drift({ nightsOver: 2, latestPsi: 0.3 }))).toEqual({
      tone: 'warn',
      text: '2 of 3 nights',
    });
    expect(driftSummary(drift({ nightsOver: 3, latestPsi: 0.3 })).text).toBe('Retrain requested');
    expect(driftSummary(drift({ latestPsi: null })).text).toBe('No data yet');
    expect(driftSummary(drift({ checked: false }))).toEqual({ tone: 'off', text: 'Not checked' });
  });
});
