import type { LegendItem } from '@/components/charts/ChartLegend';
import { withAlpha, type ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatHours, formatPercent, formatTimeOfDay } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import { minutesIntoDay } from '../model/days';
import type { DoseEvent, MonitoringDay, SymptomInterval } from '../model/monitoring';

/** The waking day shown, in minutes since midnight: 6 am to 11 pm. */
export const TIMELINE_START = 6 * 60;
export const TIMELINE_END = 23 * 60;

/** "07:00" → 420 */
function clockMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export type DoseState = 'taken' | 'missed' | 'upcoming';

export interface PlacedDose {
  dose: DoseEvent;
  state: DoseState;
  /** Where it goes on the timeline: when it was taken, or when it was due. */
  minute: number;
  /** "7 am", or "Extra dose" for one outside the schedule. */
  time: string;
  /** What the timeline shows by the dose: "7 am", "7 am missed". */
  label: string;
}

/** Each dose with whether it was taken, missed, or is still to come today. */
export function placeDoses(day: MonitoringDay, now: Date): PlacedDose[] {
  const nowMinute = day.complete ? Number.POSITIVE_INFINITY : minutesIntoDay(now, day.timezone);
  return day.doses.map((dose) => {
    const due = dose.scheduledFor === null ? null : clockMinutes(dose.scheduledFor);
    const time = dose.scheduledFor === null ? 'Extra dose' : formatTimeOfDay(due ?? 0);
    if (dose.takenAt) {
      const minute = minutesIntoDay(dose.takenAt, day.timezone);
      return { dose, state: 'taken', minute, time, label: time };
    }
    // An hour's grace, as for adherence: a dose isn't missed until then.
    const missed = due !== null && due + 60 <= nowMinute;
    return {
      dose,
      state: missed ? 'missed' : 'upcoming',
      minute: due ?? 0,
      time,
      label: missed ? `${time} missed` : time,
    };
  });
}

/** Hours above the OFF threshold, from the intervals the watch recorded. */
export function offHours(day: MonitoringDay): number {
  const off = day.symptoms.filter((s) => s.tremor > day.offThreshold).length;
  return (off * day.intervalMinutes) / 60;
}

function midpoint(day: MonitoringDay, interval: SymptomInterval): number {
  return minutesIntoDay(interval.start, day.timezone) + day.intervalMinutes / 2;
}

/** Line data with a break wherever the watch was off, so gaps show as gaps. */
function withGaps(
  day: MonitoringDay,
  value: (interval: SymptomInterval) => number,
): (number | null)[][] {
  const points: (number | null)[][] = [];
  let previous: number | null = null;
  for (const interval of day.symptoms) {
    const minute = midpoint(day, interval);
    if (previous !== null && minute - previous > day.intervalMinutes * 1.5) {
      points.push([previous + day.intervalMinutes, null]);
    }
    points.push([minute, value(interval)]);
    previous = minute;
  }
  return points;
}

function nearestInterval(day: MonitoringDay, minute: number): SymptomInterval | undefined {
  return day.symptoms.find(
    (interval) => Math.abs(midpoint(day, interval) - minute) <= day.intervalMinutes / 2,
  );
}

export interface TimelineChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

export function timelineChart(
  day: MonitoringDay,
  dayLabel: string,
  now: Date,
  theme: ChartTheme,
): TimelineChart {
  const doses = placeDoses(day, now);
  const recordedHours = (day.symptoms.length * day.intervalMinutes) / 60;
  const taken = doses.filter((d) => d.state === 'taken').length;
  const due = doses.filter((d) => d.state !== 'upcoming').length;
  const checkIns = day.checkIns.map((checkIn) => {
    const minute = minutesIntoDay(checkIn.requestedAt, day.timezone);
    return [minute, nearestInterval(day, minute)?.tremor ?? null];
  });

  const label =
    day.symptoms.length === 0
      ? `Symptom timeline, ${dayLabel}: no watch data.`
      : `Symptom timeline, ${dayLabel}: above the OFF threshold for ${formatHours(offHours(day))} ` +
        `of ${formatHours(recordedHours)} recorded. ${taken} of ${due} doses due so far taken.`;

  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const markLineBase = { silent: true, symbol: ['none', 'none'], animation: false };

  const doseLines = doses.map((placed) => ({
    xAxis: placed.minute,
    lineStyle: {
      color: placed.state === 'missed' ? theme.missed : theme.dose,
      type: placed.state === 'taken' ? ('solid' as const) : ('dashed' as const),
      width: 2,
      opacity: placed.state === 'upcoming' ? 0.6 : 1,
    },
    label: {
      formatter: placed.label,
      position: 'end' as const,
      color: theme.ink,
      fontFamily: theme.fontFamily,
      fontSize: 11,
    },
  }));

  const nowLine = day.complete
    ? []
    : [
        {
          xAxis: minutesIntoDay(now, day.timezone),
          lineStyle: { color: theme.ink, type: 'solid' as const, width: 1 },
          label: { formatter: 'Now', position: 'start' as const, color: theme.ink, fontSize: 11 },
        },
      ];

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: [
      { top: 28, left: 32, right: 12, height: 180 },
      { top: 236, left: 32, right: 12, height: 44 },
    ],
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: theme.axisLine } },
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      formatter: (params) => {
        const first = Array.isArray(params) ? params[0] : params;
        const minute = Number((first as { axisValue?: number } | undefined)?.axisValue ?? NaN);
        const interval = nearestInterval(day, minute);
        const time = escapeHtml(formatTimeOfDay(Math.floor(minute / 5) * 5));
        if (!interval) return `${time}<br/>Watch not worn`;
        return (
          `<strong>${time}</strong><br/>` +
          `Tremor estimate <strong>${interval.tremor.toFixed(1)}</strong> ` +
          `(${interval.tremorLow.toFixed(1)} to ${interval.tremorHigh.toFixed(1)})<br/>` +
          `Dyskinesia likelihood <strong>${formatPercent(interval.dyskinesia)}</strong>`
        );
      },
    },
    xAxis: [0, 1].map((gridIndex) => ({
      type: 'value' as const,
      gridIndex,
      min: TIMELINE_START,
      max: TIMELINE_END,
      interval: 120,
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        ...axisText,
        show: gridIndex === 1,
        hideOverlap: true,
        formatter: (minute: number) => formatTimeOfDay(minute),
      },
    })),
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: 0,
        max: 4,
        interval: 1,
        axisLabel: axisText,
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 1,
        interval: 1,
        axisLabel: { ...axisText, formatter: (value: number) => formatPercent(value) },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
    ],
    series: [
      // The uncertainty band: an invisible line at the low end, and the band stacked on it.
      {
        name: 'band-low',
        type: 'line',
        data: withGaps(day, (s) => s.tremorLow),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        silent: true,
        tooltip: { show: false },
      },
      {
        name: 'Model uncertainty',
        type: 'line',
        data: withGaps(day, (s) => s.tremorHigh - s.tremorLow),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { color: withAlpha(theme.tremor, 0.22) },
        silent: true,
      },
      {
        name: 'Tremor estimate',
        type: 'line',
        data: withGaps(day, (s) => s.tremor),
        symbol: 'none',
        lineStyle: { color: theme.tremor, width: 2, cap: 'round', join: 'round' },
        itemStyle: { color: theme.tremor },
        markLine: {
          ...markLineBase,
          data: [
            {
              yAxis: day.offThreshold,
              lineStyle: { color: theme.inkMuted, type: 'dashed', width: 1 },
              // Named in the legend: a label on the line would collide with the data.
              label: { show: false },
            },
            ...doseLines,
            ...nowLine,
          ],
        },
      },
      {
        name: 'Check-in',
        type: 'scatter',
        data: checkIns,
        symbol: 'circle',
        symbolSize: 10,
        itemStyle: { color: theme.surface, borderColor: theme.ink, borderWidth: 2 },
        z: 5,
      },
      {
        name: 'Dyskinesia likelihood',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: withGaps(day, (s) => s.dyskinesia),
        symbol: 'none',
        lineStyle: { color: theme.dyskinesia, width: 2 },
        itemStyle: { color: theme.dyskinesia },
        areaStyle: { color: withAlpha(theme.dyskinesia, 0.15) },
      },
    ],
  };

  const legend: LegendItem[] = [
    { label: 'Tremor estimate', color: theme.tremor, mark: 'line' },
    { label: 'Model uncertainty', color: theme.tremor, mark: 'band' },
    { label: 'Dyskinesia likelihood', color: theme.dyskinesia, mark: 'line' },
    { label: 'OFF threshold', color: theme.inkMuted, mark: 'dashed' },
    { label: 'Dose taken', color: theme.dose, mark: 'line' },
    ...(doses.some((d) => d.state === 'missed')
      ? [{ label: 'Dose missed', color: theme.missed, mark: 'dashed' as const }]
      : []),
    ...(doses.some((d) => d.state === 'upcoming')
      ? [{ label: 'Dose to come', color: theme.dose, mark: 'dashed' as const }]
      : []),
    { label: 'Check-in', color: theme.ink, mark: 'ring' },
  ];

  return { option, label, legend };
}

export interface TimelineHour {
  hour: string;
  /** Average tremor estimate, or null if the watch was off all hour. */
  tremor: number | null;
  /** Highest dyskinesia likelihood. */
  dyskinesia: number | null;
  doses: string[];
}

/** The day hour by hour, for the table view. */
export function timelineHours(day: MonitoringDay, now: Date): TimelineHour[] {
  const doses = placeDoses(day, now);
  const hours: TimelineHour[] = [];
  for (let start = TIMELINE_START; start < TIMELINE_END; start += 60) {
    const inHour = day.symptoms.filter((s) => {
      const minute = minutesIntoDay(s.start, day.timezone);
      return minute >= start && minute < start + 60;
    });
    hours.push({
      hour: formatTimeOfDay(start),
      tremor: inHour.length
        ? Math.round((inHour.reduce((sum, s) => sum + s.tremor, 0) / inHour.length) * 10) / 10
        : null,
      dyskinesia: inHour.length ? Math.max(...inHour.map((s) => s.dyskinesia)) : null,
      doses: doses
        .filter((d) => d.minute >= start && d.minute < start + 60)
        .map((d) => {
          const when =
            d.state === 'taken' && d.dose.takenAt
              ? `taken ${formatTimeOfDay(minutesIntoDay(d.dose.takenAt, day.timezone))}`
              : d.state === 'missed'
                ? 'missed'
                : 'to come';
          return `${d.dose.medicineName} (${d.time}): ${when}`;
        }),
    });
  }
  return hours;
}
