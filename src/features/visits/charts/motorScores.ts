import type { LegendItem } from '@/components/charts/ChartLegend';
import type { ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatDate } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import type { SignedVisit } from '../model/visit';

const PAD_MS = 4 * 24 * 60 * 60 * 1000;

export interface MotorScoresChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

/**
 * MDS-UPDRS Part III at each visit, ON and OFF apart: an OFF score and an ON score
 * aren't comparable, so they're separate series with different marks.
 */
export function motorScoresChart(
  visits: readonly SignedVisit[],
  now: Date,
  theme: ChartTheme,
): MotorScoresChart {
  const scored = visits
    .filter((v) => v.updrsPart3Total !== null)
    .sort((a, b) => a.visitedAt.getTime() - b.visitedAt.getTime());
  const point = (v: SignedVisit) => [v.visitedAt.getTime(), v.updrsPart3Total];
  const on = scored.filter((v) => v.medicationState === 'on');
  const off = scored.filter((v) => v.medicationState === 'off');
  const highest = Math.max(40, ...scored.map((v) => (v.updrsPart3Total ?? 0) + 8));
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };

  const series = (name: string, data: SignedVisit[], colour: string, symbol: string) => ({
    name,
    type: 'line' as const,
    data: data.map(point),
    symbol,
    symbolSize: 11,
    lineStyle: { color: colour, width: 2 },
    itemStyle: { color: colour, borderColor: theme.surface, borderWidth: 2 },
    label: {
      show: true,
      position: 'top' as const,
      color: theme.ink,
      fontFamily: theme.fontFamily,
      fontSize: 11,
      formatter: (p: { value: unknown }) => String((p.value as number[])[1]),
    },
  });

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 24, left: 36, right: 16, bottom: 28 },
    tooltip: {
      trigger: 'item',
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      formatter: (params) => {
        const p = Array.isArray(params) ? params[0] : params;
        const [time, score] = ((p as { value?: unknown })?.value as [number, number]) ?? [0, 0];
        // All of it escaped, numbers too: they come from the Backend.
        return `<strong>${escapeHtml(formatDate(new Date(time), now))}</strong><br/>${escapeHtml((p as { seriesName?: string }).seriesName ?? '')}: <strong>${escapeHtml(String(score))}</strong>`;
      },
    },
    xAxis: {
      type: 'time',
      // Room either side, so the first and last visits aren't on the chart's edges.
      min: (range: { min: number }) => range.min - PAD_MS,
      max: (range: { max: number }) => range.max + PAD_MS,
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        ...axisText,
        hideOverlap: true,
        formatter: (time: number) => formatDate(new Date(time), now),
      },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: Math.ceil(highest / 10) * 10,
      axisLabel: axisText,
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    series: [
      series('OFF', off, theme.tremor, 'diamond'),
      series('ON', on, theme.comparison, 'circle'),
    ].filter((s) => s.data.length > 0),
  };

  const legend: LegendItem[] = [
    ...(off.length
      ? [{ label: 'OFF during the exam', color: theme.tremor, mark: 'line' as const }]
      : []),
    ...(on.length
      ? [{ label: 'ON during the exam', color: theme.comparison, mark: 'line' as const }]
      : []),
  ];

  const describe = (v: SignedVisit) =>
    `${v.updrsPart3Total} ${v.medicationState.toUpperCase()} on ${formatDate(v.visitedAt, now)}`;
  const label =
    scored.length === 0
      ? 'No motor scores recorded yet.'
      : `MDS-UPDRS Part III at ${scored.length} ${scored.length === 1 ? 'visit' : 'visits'}: ${scored.map(describe).join(', ')}.`;

  return { option, label, legend };
}
