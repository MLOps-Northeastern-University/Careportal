import type { LegendItem } from '@/components/charts/ChartLegend';
import { withAlpha, type ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatPercent } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import {
  AGREEMENT_LABELS,
  DRIFT_OUTPUTS,
  LOWER_IS_BETTER,
  nightDate,
  nightsIn,
  patientsPerNight,
  seriesOf,
  SLICE_GROUP_NAMES,
  SLICES,
  WRIST_FEATURES,
  type AgreementMetric,
  type MetricRow,
  type Release,
  type ScoringHour,
  type SliceGroup,
  type SystemAlert,
  HEADLINE_LABELS,
  HEADLINE_METRICS,
} from '../model/ops';

/*
 * The Monitoring page's charts: each returns the chart's option, a sentence for screen readers,
 * and its legend (an HTML key above the chart, as the portal's other charts have).
 */

export interface OpsChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

const dayMonth = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const hourOnly = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  hour12: true,
  timeZone: 'UTC',
});

export const nightLabel = (night: string) => dayMonth.format(nightDate(night));
export const hourLabel = (hour: Date) => hourOnly.format(hour).replace(' ', ' ');
const fixed = (digits: number) => (v: number) => v.toFixed(digits);

function base(theme: ChartTheme, labels: string[], extra: Partial<ChartOption> = {}): ChartOption {
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  return {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 16, left: 44, right: 16, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      axisLabel: { ...axisText, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      axisLabel: axisText,
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    ...extra,
  };
}

const line = (name: string, data: (number | null)[], color: string, width = 2.2) => ({
  name,
  type: 'line' as const,
  data: data.map((v) => (v === null ? '-' : v)),
  smooth: 0.3,
  showSymbol: data.filter((v) => v !== null).length < 12,
  symbolSize: 5,
  connectNulls: false,
  lineStyle: { width, color },
  itemStyle: { color },
});

/** A tooltip listing each series at the hovered night, with how many rows each value is from. */
function nightTooltip(
  nights: string[],
  format: (v: number) => string,
  counts?: (seriesIndex: number, dataIndex: number) => number,
) {
  return (params: unknown) => {
    const list = (Array.isArray(params) ? params : [params]) as {
      seriesName: string;
      value: number | string;
      dataIndex: number;
      seriesIndex: number;
      marker: string;
    }[];
    const first = list[0];
    if (!first) return '';
    const lines = list
      .filter((p) => typeof p.value === 'number')
      .map((p) => {
        const n = counts?.(p.seriesIndex, p.dataIndex);
        const from = n ? ` <span style="opacity:.65">(${n})</span>` : '';
        return `${p.marker}${escapeHtml(p.seriesName)} <strong>${format(p.value as number)}</strong>${from}`;
      });
    return `<strong>${escapeHtml(nightLabel(nights[first.dataIndex] ?? ''))}</strong><br/>${lines.join('<br/>') || 'No value'}`;
  };
}

// ---------- Overview and Model ----------

/** A share axis from 40% (or lower, if a value is) to 100%. */
const shareMin = (v: { min: number }) => Math.min(0.4, Math.floor(v.min * 10) / 10);

/** Accuracy, OFF recall and precision, dyskinesia and tremor recall, against the check-ins. */
export function agreementChart(rows: readonly MetricRow[], theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const names: AgreementMetric[] = [
    'accuracy',
    'off_recall',
    'off_precision',
    'dyskinetic_recall',
    'tremor_recall',
  ];
  const colors = [
    theme.brand,
    theme.palette[4] ?? theme.inkMuted,
    theme.palette[3] ?? theme.inkMuted,
    theme.dyskinesia,
    theme.tremor,
  ];
  const series = names.map((name) => seriesOf(rows, name, 'all', nights));
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        min: shareMin,
        max: 1,
        axisLabel: {
          color: theme.inkMuted,
          fontFamily: theme.fontFamily,
          fontSize: 12,
          formatter: (v: number) => formatPercent(v),
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, formatPercent, (s, i) => series[s]?.[i]?.count ?? 0),
      },
      series: names.map((name, i) =>
        line(
          AGREEMENT_LABELS[name],
          series[i]!.map((v) => v.value),
          colors[i]!,
        ),
      ),
    }),
    label:
      'Accuracy, OFF recall, OFF precision, dyskinesia recall and tremor recall against the patients’ check-ins, by night.',
    legend: names.map((name, i) => ({
      label: AGREEMENT_LABELS[name],
      color: colors[i]!,
      mark: 'line',
    })),
  };
}

/** One agreement metric, for everyone or for each group of patients. */
export function metricBySliceChart(
  rows: readonly MetricRow[],
  metric: AgreementMetric,
  group: SliceGroup,
  theme: ChartTheme,
): OpsChart {
  const nights = nightsIn(rows);
  const groups = SLICES[group];
  const brier = metric === 'brier';
  const format = brier ? fixed(3) : formatPercent;
  const series = groups.map(([slice]) => seriesOf(rows, metric, slice, nights));
  const label = AGREEMENT_LABELS[metric];
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        min: brier ? 0.05 : shareMin,
        max: brier ? 0.35 : 1,
        axisLabel: {
          color: theme.inkMuted,
          fontFamily: theme.fontFamily,
          fontSize: 12,
          formatter: brier ? fixed(2) : (v: number) => formatPercent(v),
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, format, (s, i) => series[s]?.[i]?.count ?? 0),
      },
      series: groups.map(([, name], i) =>
        line(
          name,
          series[i]!.map((v) => v.value),
          theme.palette[i] ?? theme.brand,
        ),
      ),
    }),
    label: `${label}${LOWER_IS_BETTER.has(metric) ? ' (lower is better)' : ''} by night, ${group === 'all' ? 'for' : 'by'} ${SLICE_GROUP_NAMES[group]}.`,
    legend: groups.map(([, name], i) => ({
      label: name,
      color: theme.palette[i] ?? theme.brand,
      mark: 'line',
    })),
  };
}

/** Hours the engine scored each night, and how many patients they came from. */
export function volumeChart(rows: readonly MetricRow[], theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const hours = seriesOf(rows, 'predictions', 'all', nights);
  const patients = patientsPerNight(rows, nights);
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  return {
    option: base(theme, nights.map(nightLabel), {
      grid: { top: 16, left: 44, right: 36, bottom: 28 },
      yAxis: [
        { type: 'value', axisLabel: axisText, splitLine: { lineStyle: { color: theme.gridLine } } },
        { type: 'value', axisLabel: axisText, splitLine: { show: false }, minInterval: 1 },
      ],
      series: [
        {
          name: 'Hours scored',
          type: 'bar',
          data: hours.map((v) => v.value ?? '-'),
          barMaxWidth: 14,
          itemStyle: { color: withAlpha(theme.brand, 0.8), borderRadius: [3, 3, 0, 0] },
        },
        {
          ...line(
            'Patients',
            patients.map((v) => v.value),
            theme.tremor,
          ),
          yAxisIndex: 1,
          step: 'middle',
          smooth: false,
        },
      ],
    }),
    label: 'Hours scored each night, and the patients they came from.',
    legend: [
      { label: 'Hours scored', color: theme.brand, mark: 'bar' },
      { label: 'Patients (right axis)', color: theme.tremor, mark: 'line' },
    ],
  };
}

/**
 * Prediction drift: the PSI of P(OFF), P(dyskinesia) and P(any tremor) each night, with the
 * watch (0.1) and retrain (limit) lines. A night over the limit gets a red dot.
 */
export function psiChart(rows: readonly MetricRow[], limit: number, theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const outputs = DRIFT_OUTPUTS.map(([, metric, label], i) => ({
    metric,
    label,
    color: [theme.brand, theme.dyskinesia, theme.tremor][i]!,
    values: seriesOf(rows, metric, 'all', nights),
  }));
  const markLine = {
    silent: true,
    symbol: ['none', 'none'],
    animation: false,
    data: [
      {
        yAxis: 0.1,
        lineStyle: { color: theme.warning, type: 'dashed' as const, width: 1.5 },
        label: { show: false },
      },
      {
        yAxis: limit,
        lineStyle: { color: theme.missed, type: 'dashed' as const, width: 1.5 },
        label: { show: false },
      },
    ],
  };
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        min: 0,
        max: (v: { max: number }) => Math.max(0.4, Math.ceil(v.max * 10) / 10),
        axisLabel: {
          color: theme.inkMuted,
          fontFamily: theme.fontFamily,
          fontSize: 12,
          formatter: fixed(2),
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, fixed(3), (s, i) => outputs[s]?.values[i]?.count ?? 0),
      },
      series: outputs.map((o, i) => ({
        name: o.label,
        type: 'line' as const,
        data: o.values.map((v) =>
          v.value === null
            ? '-'
            : {
                value: v.value,
                itemStyle: { color: v.value > limit ? theme.missed : o.color },
                symbolSize: v.value > limit ? 8 : 4,
              },
        ),
        smooth: 0.3,
        lineStyle: { width: 2, color: o.color },
        itemStyle: { color: o.color },
        ...(i === 0 ? { markLine } : {}),
      })),
    }),
    label: `Prediction drift (PSI against the training data) of P(OFF), P(dyskinesia) and P(any tremor), by night. Any of them over ${limit} three nights in a row asks for a retrain.`,
    legend: [
      ...outputs.map((o) => ({ label: o.label, color: o.color, mark: 'line' as const })),
      { label: 'Over the retrain line', color: theme.missed, mark: 'dot' },
      { label: 'Watch: 0.1', color: theme.warning, mark: 'dashed' },
      { label: `Retrain: ${limit}`, color: theme.missed, mark: 'dashed' },
    ],
  };
}

/** Input drift: how many training SDs each wrist feature's mean has moved, by night. */
export function featureShiftChart(rows: readonly MetricRow[], theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const series = WRIST_FEATURES.map((f) => seriesOf(rows, `shift_${f}`, 'all', nights));
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        min: 0,
        axisLabel: {
          color: theme.inkMuted,
          fontFamily: theme.fontFamily,
          fontSize: 12,
          formatter: fixed(2),
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, fixed(2)),
      },
      series: WRIST_FEATURES.map((f, i) =>
        line(
          f,
          series[i]!.map((v) => v.value),
          theme.palette[i] ?? theme.brand,
          f.startsWith('tremor') ? 2.2 : 1.4,
        ),
      ),
    }),
    label:
      'How far each wrist feature’s nightly mean has moved from training, in training standard deviations.',
    legend: WRIST_FEATURES.map((f, i) => ({
      label: f,
      color: theme.palette[i] ?? theme.brand,
      mark: 'line',
    })),
  };
}

// ---------- Data ----------

export function wearChart(rows: readonly MetricRow[], theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const worn = seriesOf(rows, 'worn_hour_share', 'all', nights);
  const usable = seriesOf(rows, 'usable_hour_share', 'all', nights);
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        min: 0.5,
        max: 1,
        axisLabel: {
          color: theme.inkMuted,
          fontFamily: theme.fontFamily,
          fontSize: 12,
          formatter: (v: number) => formatPercent(v),
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, formatPercent),
      },
      series: [
        {
          ...line(
            'Worn',
            worn.map((v) => v.value),
            theme.brand,
          ),
          areaStyle: { color: withAlpha(theme.brand, 0.08) },
        },
        line(
          'Usable',
          usable.map((v) => v.value),
          theme.tremor,
        ),
      ],
    }),
    label: 'Share of waking hours the watch was worn, and of those, usable for scoring, by night.',
    legend: [
      { label: 'Worn', color: theme.brand, mark: 'line' },
      { label: 'Usable for scoring', color: theme.tremor, mark: 'line' },
    ],
  };
}

export function delayChart(rows: readonly MetricRow[], theme: ChartTheme): OpsChart {
  const nights = nightsIn(rows);
  const delay = seriesOf(rows, 'chunk_delay_minutes_p95', 'all', nights);
  const SLOW = 20;
  return {
    option: base(theme, nights.map(nightLabel), {
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme.surface,
        borderColor: theme.gridLine,
        textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
        formatter: nightTooltip(nights, (v) => `${v.toFixed(1)} min`),
      },
      series: [
        {
          name: '95th percentile delay',
          type: 'bar',
          barMaxWidth: 12,
          data: delay.map((v) =>
            v.value === null
              ? '-'
              : {
                  value: v.value,
                  itemStyle: {
                    color: v.value > SLOW ? theme.warning : theme.palette[4],
                    borderRadius: [3, 3, 0, 0],
                  },
                },
          ),
        },
      ],
    }),
    label: `95th percentile minutes from a chunk being recorded to reaching the Backend, by night. Over ${SLOW} minutes is marked.`,
    legend: [
      { label: '95th percentile delay', color: theme.palette[4] ?? theme.brand, mark: 'bar' },
      { label: `Over ${SLOW} min`, color: theme.warning, mark: 'bar' },
    ],
  };
}

export function scoringChart(hours: readonly ScoringHour[], theme: ChartTheme): OpsChart {
  return {
    option: base(
      theme,
      hours.map((h) => hourLabel(h.hour)),
      {
        series: [
          {
            name: 'Hours scored',
            type: 'bar',
            barMaxWidth: 10,
            data: hours.map((h) => h.hoursScored),
            itemStyle: { color: theme.brand, borderRadius: [2, 2, 0, 0] },
          },
        ],
      },
    ),
    label: 'Patient-hours the engine scored in each hour of the last two days (UTC).',
    legend: [{ label: 'Patient-hours scored', color: theme.brand, mark: 'bar' }],
  };
}

// ---------- Alerts and releases ----------

/** Alerts opened each day, by source, for the last days. */
export function alertsPerDayChart(
  alerts: readonly SystemAlert[],
  days: number,
  theme: ChartTheme,
  now = new Date(),
): OpsChart {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const nights = Array.from({ length: days }, (_, i) =>
    new Date(today - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
  );
  const sources = [
    ['monitoring', 'Services', theme.palette[4]],
    ['ci', 'CI', theme.tremor],
    ['drift', 'Drift', theme.warning],
  ] as const;
  const count = (source: string, night: string) =>
    alerts.filter((a) => a.source === source && a.openedAt.toISOString().slice(0, 10) === night)
      .length;
  return {
    option: base(theme, nights.map(nightLabel), {
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: theme.inkMuted, fontSize: 12 },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      series: sources.map(([source, name, color]) => ({
        name,
        type: 'bar',
        stack: 'alerts',
        barMaxWidth: 14,
        data: nights.map((n) => count(source, n)),
        itemStyle: { color },
      })),
    }),
    label: `System alerts opened each day for the last ${days} days, by source.`,
    legend: sources.map(([, name, color]) => ({
      label: name,
      color: color ?? theme.brand,
      mark: 'bar',
    })),
  };
}

/** Each release's headline test results (held-out patients), side by side. */
export function releasesChart(releases: readonly Release[], theme: ChartTheme): OpsChart {
  const shown = [...releases].sort((a, b) => a.version - b.version);
  const names = [...HEADLINE_METRICS].reverse();
  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 8, left: 210, right: 24, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: theme.gridLine, opacity: 0.4 } },
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      valueFormatter: (v) => (typeof v === 'number' ? v.toFixed(3) : '—'),
    },
    xAxis: {
      type: 'value',
      min: 0.5,
      max: 1,
      axisLabel: { color: theme.inkMuted, fontSize: 12 },
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    yAxis: {
      type: 'category',
      data: names.map((n) => HEADLINE_LABELS[n]),
      axisLabel: { color: theme.ink, fontSize: 12 },
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: shown.map((r, i) => ({
      name: `v${r.version} ${r.candidate ?? ''}`.trim(),
      type: 'bar' as const,
      barMaxWidth: 12,
      data: names.map((n) => r.headline[n] ?? '-'),
      itemStyle: { color: theme.palette[i] ?? theme.brand, borderRadius: 3 },
    })),
  };
  return {
    option,
    label:
      'Each release’s test results on held-out patients: within-patient AUC for OFF, dyskinesia and tremor, and AUC for sleep.',
    legend: shown.map((r, i) => ({
      label: `v${r.version} ${r.candidate ?? ''}`.trim(),
      color: theme.palette[i] ?? theme.brand,
      mark: 'bar' as const,
    })),
  };
}
