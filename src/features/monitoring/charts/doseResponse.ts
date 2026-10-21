import type { LegendItem } from '@/components/charts/ChartLegend';
import { withAlpha, type ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { escapeHtml } from '@/lib/html';
import type { DoseResponse, DoseResponsePoint } from '../model/monitoring';

/** Minutes from a dose as a label: -60 → "−1 h", 0 → "Dose", 90 → "+1 h 30 min". */
export function formatFromDose(minutes: number): string {
  if (minutes === 0) return 'Dose';
  const sign = minutes > 0 ? '+' : '−';
  const total = Math.abs(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const parts = [hours ? `${hours} h` : '', rest ? `${rest} min` : ''].filter(Boolean);
  return `${sign}${parts.join(' ')}`;
}

export interface OnWindow {
  /** Minutes after the dose the estimate first drops below the OFF threshold. */
  from: number;
  /** Minutes after the dose it's last below it. */
  to: number;
}

/** When a dose is working: the stretch after it with the estimate below the OFF threshold. */
export function onWindow(points: readonly DoseResponsePoint[], threshold: number): OnWindow | null {
  const after = points.filter((p) => p.minutes > 0);
  const firstOn = after.findIndex((p) => p.tremor < threshold);
  if (firstOn === -1) return null;
  let last = firstOn;
  while (last + 1 < after.length && (after[last + 1]?.tremor ?? threshold) < threshold) last++;
  const from = after[firstOn]?.minutes ?? 0;
  const to = after[last]?.minutes ?? from;
  return { from, to };
}

/** "ON from about 30 min to 2 h 45 min after a dose (first week: to 3 h 45 min)." */
export function describeOnWindow(response: DoseResponse): string {
  const recent = onWindow(response.points, response.offThreshold);
  if (!recent) return 'Doses are not bringing the estimate below the OFF threshold.';
  const span = (minutes: number) => formatFromDose(minutes).slice(1);
  const sentence = `ON from about ${span(recent.from)} to ${span(recent.to)} after a dose`;
  const baseline = response.baselinePoints
    ? onWindow(response.baselinePoints, response.offThreshold)
    : null;
  return baseline && baseline.to !== recent.to
    ? `${sentence} (first week: to ${span(baseline.to)}).`
    : `${sentence}.`;
}

export interface DoseResponseChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

export function doseResponseChart(response: DoseResponse, theme: ChartTheme): DoseResponseChart {
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const byMinute = (points: readonly DoseResponsePoint[] | null) =>
    new Map((points ?? []).map((p) => [p.minutes, p]));
  const recent = byMinute(response.points);
  const baseline = byMinute(response.baselinePoints);

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 16, left: 32, right: 12, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: theme.axisLine } },
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      formatter: (params) => {
        const first = Array.isArray(params) ? params[0] : params;
        const minute = Number((first as { axisValue?: number } | undefined)?.axisValue ?? NaN);
        const now = recent.get(minute);
        const then = baseline.get(minute);
        return [
          `<strong>${escapeHtml(formatFromDose(minute))}</strong>`,
          now && `Last ${response.periodDays} days <strong>${now.tremor.toFixed(1)}</strong>`,
          then && `First week <strong>${then.tremor.toFixed(1)}</strong>`,
        ]
          .filter(Boolean)
          .join('<br/>');
      },
    },
    xAxis: {
      type: 'value',
      min: -60,
      max: 300,
      interval: 60,
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        ...axisText,
        hideOverlap: true,
        formatter: (minutes: number) => formatFromDose(minutes),
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 4,
      interval: 1,
      axisLabel: axisText,
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    series: [
      {
        name: 'band-low',
        type: 'line',
        data: response.points.map((p) => [p.minutes, p.tremorLow]),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        silent: true,
      },
      {
        name: 'Model uncertainty',
        type: 'line',
        data: response.points.map((p) => [p.minutes, p.tremorHigh - p.tremorLow]),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { color: withAlpha(theme.tremor, 0.22) },
        silent: true,
      },
      {
        name: `Last ${response.periodDays} days`,
        type: 'line',
        data: response.points.map((p) => [p.minutes, p.tremor]),
        symbol: 'none',
        smooth: 0.3,
        lineStyle: { color: theme.tremor, width: 2 },
        itemStyle: { color: theme.tremor },
        markLine: {
          silent: true,
          symbol: ['none', 'none'],
          animation: false,
          data: [
            {
              yAxis: response.offThreshold,
              lineStyle: { color: theme.inkMuted, type: 'dashed', width: 1 },
              // Named in the legend: a label on the line would collide with the data.
              label: { show: false },
            },
            {
              xAxis: 0,
              lineStyle: { color: theme.dose, type: 'solid', width: 2 },
              label: { show: false },
            },
          ],
        },
      },
      ...(response.baselinePoints
        ? [
            {
              name: 'First week',
              type: 'line' as const,
              data: response.baselinePoints.map((p) => [p.minutes, p.tremor]),
              symbol: 'none',
              smooth: 0.3,
              lineStyle: { color: theme.comparison, width: 2, type: 'dashed' as const },
              itemStyle: { color: theme.comparison },
            },
          ]
        : []),
    ],
  };

  const legend: LegendItem[] = [
    { label: `Last ${response.periodDays} days`, color: theme.tremor, mark: 'line' },
    ...(response.baselinePoints
      ? [{ label: 'First week', color: theme.comparison, mark: 'dashed' as const }]
      : []),
    { label: 'Dose', color: theme.dose, mark: 'line' },
    { label: 'OFF threshold', color: theme.inkMuted, mark: 'dashed' },
  ];

  const medicine = response.medicineName ? `${response.medicineName} ` : '';
  const label = `Average tremor estimate around a ${medicine}dose, over ${response.dosesCounted} doses. ${describeOnWindow(response)}`;

  return { option, label, legend };
}
