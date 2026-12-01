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
    });
  }

  it('colours drift by how close it is to the retrain line', () => {
    const chart = psiChart(rows, 0.25, CHART_THEMES.light);
    const data = (
      chart.option.series as { data: ({ value: number; itemStyle: { color: string } } | '-')[] }[]
    )[0]!.data;
    const colours = new Set(
      data
        .filter((d) => d !== '-')
        .map((d) => (d as { itemStyle: { color: string } }).itemStyle.color),
    );
    expect(colours.size).toBe(3);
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
