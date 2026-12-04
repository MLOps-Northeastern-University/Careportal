import { describe, expect, it } from 'vitest';
import { CHART_THEMES } from '@/components/charts/theme';
import { buildAlerts, buildMetricRows, buildScoring, FAKE_RELEASES } from '../mocks/fakeOps';
import type { MetricRow, Release, SystemAlert } from '../model/ops';
import {
  agreementChart,
  alertsPerDayChart,
  delayChart,
  featureShiftChart,
  hourLabel,
  metricBySliceChart,
  nightLabel,
  psiChart,
  releasesChart,
  scoringChart,
  volumeChart,
  wearChart,
} from './opsCharts';

const NOW = new Date('2026-12-01T05:00:00Z');
const rows: MetricRow[] = buildMetricRows(NOW).map((r) => ({
  night: r.night,
  modelId: r.model_id,
  name: r.name,
  slice: r.slice,
  value: r.value,
  count: r.count,
  details: (r.details as Record<string, unknown> | null) ?? null,
}));

type Formatter = (params: unknown) => string;
const tooltipOf = (chart: { option: { tooltip?: unknown } }) =>
  (chart.option.tooltip as { formatter?: Formatter } | undefined)?.formatter;
const point = (seriesName: string, value: number | string, dataIndex = 0, seriesIndex = 0) => ({
  seriesName,
  value,
  dataIndex,
  seriesIndex,
  marker: '•',
});

describe('the Monitoring charts', () => {
  for (const scheme of ['light', 'dark'] as const) {
    const theme = CHART_THEMES[scheme];

    it(`draws every nightly chart with a legend and a label (${scheme})`, () => {
      const charts = [
        agreementChart(rows, theme),
        metricBySliceChart(rows, 'accuracy', 'sex', theme),
        metricBySliceChart(rows, 'brier', 'age', theme),
        metricBySliceChart(rows, 'off_recall', 'all', theme),
        volumeChart(rows, theme),
        psiChart(rows, 0.25, theme),
        featureShiftChart(rows, theme),
        wearChart(rows, theme),
        delayChart(rows, theme),
      ];
      for (const chart of charts) {
        expect(chart.label.length).toBeGreaterThan(20);
        expect(chart.legend.length).toBeGreaterThan(0);
        expect(chart.option.series).toBeDefined();
      }
      expect(metricBySliceChart(rows, 'brier', 'age', theme).label).toContain('lower is better');
      expect(metricBySliceChart(rows, 'accuracy', 'sex', theme).legend.map((l) => l.label)).toEqual(
        ['Female', 'Male'],
      );
      const dbs = metricBySliceChart(rows, 'tremor_balanced_accuracy', 'dbs', theme);
      expect(dbs.legend.map((l) => l.label)).toEqual(['DBS', 'No DBS']);
      expect(dbs.label).toBe('Tremor balanced accuracy by night, by DBS.');
      expect(
        (dbs.option.series as { data: unknown[] }[]).every((s) =>
          s.data.some((v) => typeof v === 'number'),
        ),
      ).toBe(true);
      expect(agreementChart(rows, theme).legend.map((l) => l.label)).toEqual([
        'Accuracy',
        'OFF recall',
        'OFF precision',
        'Dyskinesia recall',
        'Tremor recall',
      ]);
    });
  }

  it('draws drift for all three outputs, marking the nights over the retrain line', () => {
    const theme = CHART_THEMES.light;
    const chart = psiChart(rows, 0.25, theme);
    const series = chart.option.series as {
      name: string;
      data: ({ value: number; itemStyle: { color: string } } | '-')[];
    }[];
    expect(series.map((s) => s.name)).toEqual(['P(OFF)', 'P(dyskinesia)', 'P(any tremor)']);
    const over = (s: (typeof series)[number]) =>
      s.data.filter((d) => d !== '-' && d.itemStyle.color === theme.missed).length;
    // The fake data: P(OFF) over for the last two nights; the others under the line.
    expect(over(series[0]!)).toBe(2);
    expect(over(series[1]!)).toBe(0);
    expect(over(series[2]!)).toBe(0);
    expect(chart.legend.map((l) => l.label)).toContain('P(any tremor)');
  });

  it('says each night’s values in the tooltip, with how many rows they come from', () => {
    const theme = CHART_THEMES.light;
    const agreement = tooltipOf(agreementChart(rows, theme))!;
    const text = agreement([point('Accuracy', 0.7), point('OFF recall', '-', 0, 1)]);
    expect(text).toContain('Accuracy <strong>70%</strong>');
    expect(text).not.toContain('OFF recall');
    expect(agreement([])).toBe('');
    expect(tooltipOf(psiChart(rows, 0.25, theme))!(point('psi_p_off', 0.123))).toContain('0.123');
    expect(tooltipOf(delayChart(rows, theme))!([point('delay', 6.25)])).toContain('6.3 min');
    expect(
      tooltipOf(metricBySliceChart(rows, 'brier', 'all', theme))!([point('All', 0.1234)]),
    ).toContain('0.123');
    expect(tooltipOf(wearChart(rows, theme))!([point('Worn', 0.8)])).toContain('80%');
    expect(tooltipOf(featureShiftChart(rows, theme))!([point('move_mean', '-')])).toContain(
      'No value',
    );
  });

  it('draws the scoring hours, the alerts per day and the releases', () => {
    const theme = CHART_THEMES.dark;
    const hours = buildScoring(48, NOW).map((h) => ({
      hour: new Date(h.hour),
      hoursScored: h.hours_scored,
    }));
    expect((scoringChart(hours, theme).option.xAxis as { data: string[] }).data).toHaveLength(48);
    const alerts: SystemAlert[] = buildAlerts(NOW).map((a) => ({
      id: a.id,
      source: a.source,
      title: a.title,
      detail: a.detail,
      severity: a.severity,
      state: a.state,
      openedAt: new Date(a.opened_at),
      closedAt: a.closed_at ? new Date(a.closed_at) : null,
      url: a.url,
      acknowledgedBy: a.acknowledged_by,
      acknowledgedAt: a.acknowledged_at ? new Date(a.acknowledged_at) : null,
    }));
    const perDay = alertsPerDayChart(alerts, 30, theme, NOW);
    const total = (perDay.option.series as { data: number[] }[])
      .flatMap((s) => s.data)
      .reduce((a, b) => a + b, 0);
    expect(total).toBe(
      alerts.filter((a) => NOW.getTime() - a.openedAt.getTime() < 30 * 86_400_000).length,
    );
    const releases: Release[] = FAKE_RELEASES.releases.map((r) => ({
      version: r.version,
      modelId: r.model_id,
      candidate: r.candidate,
      active: r.active,
      mlflowRunId: r.mlflow_run_id,
      splitHash: r.split_hash,
      driftReference: r.drift_reference,
      testHours: r.test_hours,
      headline: r.headline,
      biasPassed: r.bias_passed,
      biasFailed: [],
    }));
    expect(releasesChart(releases, theme).legend.map((l) => l.label)).toEqual([
      'v1 window_logistic',
      'v2 motor_causal_transformer',
    ]);
  });

  it('labels nights and hours in UTC', () => {
    expect(nightLabel('2026-11-30')).toBe('30 Nov');
    expect(hourLabel(new Date('2026-12-01T15:00:00Z'))).toMatch(/^3 pm$/i);
  });
});
