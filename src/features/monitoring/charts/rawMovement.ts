import type { LegendItem } from '@/components/charts/ChartLegend';
import type { ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import type { RawMovement } from '../model/monitoring';
import type { Axis } from '../model/rawMetrics';

export interface RawMovementChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

type Point = [number, number | '-'];

/** The three axes as [time, g] pairs. A gap between chunks is `'-'`, so the line breaks there. */
function points(raw: RawMovement, values: readonly (number | null)[]): Point[] {
  const step = raw.intervalMs;
  const start = raw.start.getTime();
  return values.map((v, i) => [start + i * step, v === null ? '-' : v]);
}

/** Each axis's colour, shared by the chart and the buttons that show or hide it. */
export function axisColors(theme: ChartTheme): Record<Axis, string> {
  return { x: theme.tremor, y: theme.dyskinesia, z: theme.dose };
}

export function rawMovementChart(
  raw: RawMovement,
  theme: ChartTheme,
  visible: Record<Axis, boolean> = { x: true, y: true, z: true },
): RawMovementChart {
  const colors = axisColors(theme);
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const line = (name: string, color: string, values: readonly (number | null)[]) => ({
    name,
    type: 'line' as const,
    data: points(raw, values),
    showSymbol: false,
    sampling: 'lttb' as const,
    lineStyle: { width: 1, color },
    itemStyle: { color },
  });

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 16, left: 44, right: 12, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
    },
    xAxis: {
      type: 'time',
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      axisLabel: { ...axisText, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { ...axisText, formatter: (g: number) => `${g} g` },
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    series: (['x', 'y', 'z'] as const)
      .filter((axis) => visible[axis])
      .map((axis) => line(axis.toUpperCase(), colors[axis], raw[axis])),
  };

  const shown = (['x', 'y', 'z'] as const).filter((axis) => visible[axis]);
  return {
    option,
    label:
      `Raw wrist acceleration, ${shown.map((a) => a.toUpperCase()).join(', ') || 'no axes'} shown, ` +
      (raw.intervalMs <= 40
        ? `${raw.x.length} samples at ${raw.rateHz} per second.`
        : `${raw.x.length} points, each the average of ${(raw.intervalMs / 1000).toFixed(1)} seconds.`),
    legend: shown.map((axis) => ({ label: axis.toUpperCase(), color: colors[axis], mark: 'line' })),
  };
}
