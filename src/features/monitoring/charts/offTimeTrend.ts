import type { LegendItem } from '@/components/charts/ChartLegend';
import type { ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatHours, formatPercent } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import { formatDay } from '../model/days';
import type { MonitoringTrend } from '../model/monitoring';

export interface OffTimeTrendChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

const RECENT_DAYS = 7;

function mean(values: readonly (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
}

export function offTimeTrendChart(trend: MonitoringTrend, theme: ChartTheme): OffTimeTrendChart {
  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const days = trend.days;
  const highest = Math.max(1, ...days.map((d) => d.offHours ?? 0), trend.offHoursBaseline ?? 0);

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: { top: 16, left: 36, right: 12, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: theme.gridLine, opacity: 0.5 } },
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      formatter: (params) => {
        const first = Array.isArray(params) ? params[0] : params;
        const index = (first as { dataIndex?: number } | undefined)?.dataIndex ?? -1;
        const day = days[index];
        if (!day) return '';
        const off =
          day.offHours === null
            ? 'Watch worn too little to tell'
            : `OFF <strong>${formatHours(day.offHours)}</strong>`;
        return `<strong>${escapeHtml(formatDay(day.day))}</strong><br/>${off}<br/>Watch worn ${formatPercent(day.wearTime)}`;
      },
    },
    xAxis: {
      type: 'category',
      data: days.map((d) => formatDay(d.day)),
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      axisLabel: { ...axisText, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: Math.ceil(highest + 0.5),
      axisLabel: { ...axisText, formatter: (hours: number) => `${hours} h` },
      splitLine: { lineStyle: { color: theme.gridLine } },
    },
    series: [
      {
        name: 'OFF time',
        type: 'bar',
        // A day the watch was hardly worn has no bar, rather than a misleading low one.
        data: days.map((d) => (d.offHours === null ? '-' : d.offHours)),
        barMaxWidth: 16,
        itemStyle: { color: theme.tremor, borderRadius: [4, 4, 0, 0] },
        markLine:
          trend.offHoursBaseline === null
            ? undefined
            : {
                silent: true,
                symbol: ['none', 'none'],
                animation: false,
                data: [
                  {
                    yAxis: trend.offHoursBaseline,
                    lineStyle: { color: theme.comparison, type: 'dashed', width: 2 },
                    // Named in the legend: a label on the line would sit on the bars.
                    label: { show: false },
                  },
                ],
              },
      },
    ],
  };

  const legend: LegendItem[] = [
    { label: 'OFF time a day', color: theme.tremor, mark: 'bar' },
    ...(trend.offHoursBaseline === null
      ? []
      : [
          {
            label: `First-week average, ${formatHours(trend.offHoursBaseline)}`,
            color: theme.comparison,
            mark: 'dashed' as const,
          },
        ]),
  ];

  const recent = mean(days.slice(-RECENT_DAYS).map((d) => d.offHours));
  const label =
    `Daily OFF time over ${days.length} days.` +
    (recent === null ? '' : ` Last ${RECENT_DAYS} days average ${formatHours(recent)}.`) +
    (trend.offHoursBaseline === null
      ? ''
      : ` First-week average ${formatHours(trend.offHoursBaseline)}.`);

  return { option, label, legend };
}
