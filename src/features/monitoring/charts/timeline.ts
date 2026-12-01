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

/** The part of the day in view, in minutes since midnight: the whole day, or zoomed in. */
export interface TimelineView {
  start: number;
  end: number;
}

export const WHOLE_DAY: TimelineView = { start: TIMELINE_START, end: TIMELINE_END };

/** The narrowest view: a couple of minutes, about a dozen 10-second windows. */
export const MIN_VIEW_MINUTES = 2;

/**
 * How finely the windows are grouped, in minutes, for how much of the day is in view: the
 * whole day in 10-minute steps, down to each 10-second window on its own.
 */
export function stepFor(view: TimelineView): number {
  const span = view.end - view.start;
  if (span > 6 * 60) return 10;
  if (span > 2 * 60) return 5;
  if (span > 30) return 1;
  return 1 / 6;
}

/** "10 minutes", "5 minutes", "minute", "10-second window" */
export function stepName(step: number): string {
  if (step < 1) return '10-second window';
  return step === 1 ? 'minute' : `${step} minutes`;
}

/** One point of the zoomed-in line: the windows in one step, or an hour scored only as a whole. */
export interface ZoomPoint {
  /** The step's middle, in minutes since midnight. */
  minute: number;
  /** The step's length, in minutes. */
  width: number;
  /** The windows' average, and the lowest and highest of them. */
  mean: number;
  low: number;
  high: number;
  /** How many windows; 0 for an hour scored only as a whole (by the phone). */
  windows: number;
}

/**
 * The day's 10-second windows grouped into the view's steps: each step's average, lowest and
 * highest window. Hours without windows (scored only as a whole) keep their own point. Only the
 * view and a view's width either side are grouped, so panning shows something at once. Null when
 * the day has no windows at all.
 */
export function zoomPoints(day: MonitoringDay, view: TimelineView): ZoomPoint[] | null {
  const scores = day.windows;
  if (!scores || scores.offsets.length === 0) return null;
  const step = stepFor(view);
  const margin = view.end - view.start;
  const groups = new Map<number, { sum: number; low: number; high: number; count: number }>();
  const hoursWithWindows = new Set<number>();
  scores.offsets.forEach((offset, i) => {
    const minute = offset / 60;
    hoursWithWindows.add(Math.floor(minute / 60));
    if (minute < view.start - margin || minute >= view.end + margin) return;
    const value = scores.tremor[i] ?? 0;
    const key = Math.floor(minute / step + 1e-9);
    const group = groups.get(key);
    if (group) {
      group.sum += value;
      group.low = Math.min(group.low, value);
      group.high = Math.max(group.high, value);
      group.count += 1;
    } else {
      groups.set(key, { sum: value, low: value, high: value, count: 1 });
    }
  });
  const points: ZoomPoint[] = [...groups].map(([key, group]) => ({
    minute: (key + 0.5) * step,
    width: step,
    mean: group.sum / group.count,
    low: group.low,
    high: group.high,
    windows: group.count,
  }));
  for (const interval of day.symptoms) {
    const start = minutesIntoDay(interval.start, day.timezone);
    if (hoursWithWindows.has(Math.floor(start / 60))) continue;
    points.push({
      minute: start + day.intervalMinutes / 2,
      width: day.intervalMinutes,
      mean: interval.tremor,
      low: interval.tremorLow,
      high: interval.tremorHigh,
      windows: 0,
    });
  }
  return points.sort((a, b) => a.minute - b.minute);
}

/** Line data from zoom points, with a break wherever the watch was off. */
function zoomLine(points: ZoomPoint[], value: (point: ZoomPoint) => number): (number | null)[][] {
  const data: (number | null)[][] = [];
  let previous: ZoomPoint | null = null;
  for (const point of points) {
    if (previous && point.minute - previous.minute > (point.width + previous.width) * 0.75) {
      data.push([previous.minute + previous.width / 2, null]);
    }
    data.push([point.minute, value(point)]);
    previous = point;
  }
  return data;
}

function nearestPoint(points: ZoomPoint[], minute: number): ZoomPoint | undefined {
  return points.find((point) => Math.abs(point.minute - minute) <= point.width / 2);
}

/** "2:14 pm", with the seconds once a view is down to 10-second windows: "2:14:30 pm". */
function clockTime(minute: number, withSeconds: boolean): string {
  if (!withSeconds) return formatTimeOfDay(Math.floor(minute));
  const seconds = Math.round((minute - Math.floor(minute)) * 60) % 60;
  const [time = '', suffix = ''] = formatTimeOfDay(Math.floor(minute)).split(' ');
  const hhmm = time.includes(':') ? time : `${time}:00`;
  return `${hhmm}:${String(seconds).padStart(2, '0')} ${suffix}`;
}

/** Axis label spacing, in minutes, for the span in view. */
function axisInterval(view: TimelineView): number {
  const span = view.end - view.start;
  if (span > 6 * 60) return 120;
  if (span > 2 * 60) return 30;
  if (span > 30) return 10;
  if (span > 8) return 2;
  return 1;
}

/**
 * Where the time labels go: on round times (every 2 hours, 30 minutes, ...) within the view,
 * rather than counted from wherever a zoom happens to start.
 */
export function axisTimes(view: TimelineView): number[] {
  const every = axisInterval(view);
  const times: number[] = [];
  for (let minute = Math.ceil(view.start / every) * every; minute <= view.end; minute += every) {
    times.push(minute);
  }
  return times;
}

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

/**
 * The day's chart. With the day's 10-second windows, the line is their average per step and the
 * band their range, the step set by how far the view is zoomed in (stepFor); without them, the
 * intervals as the Backend gives them, with the model's uncertainty as the band.
 */
export function timelineChart(
  day: MonitoringDay,
  dayLabel: string,
  now: Date,
  theme: ChartTheme,
  view: TimelineView = WHOLE_DAY,
): TimelineChart {
  const zoom = zoomPoints(day, view);
  const step = stepFor(view);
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
        if (zoom) {
          const point = nearestPoint(zoom, minute);
          const time = escapeHtml(
            clockTime(point ? point.minute - point.width / 2 : minute, step < 1),
          );
          if (!point) return `${time}<br/>Watch not worn`;
          const range =
            point.windows > 1
              ? ` (${point.low.toFixed(1)} to ${point.high.toFixed(1)} over ${point.windows} windows)`
              : '';
          const dyskinesia = interval
            ? `<br/>Dyskinesia likelihood <strong>${formatPercent(interval.dyskinesia)}</strong>`
            : '';
          return (
            `<strong>${time}</strong><br/>` +
            `Tremor estimate <strong>${point.mean.toFixed(1)}</strong>${range}${dyskinesia}`
          );
        }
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
    // Scroll or pinch to zoom, drag to pan; the view comes back in, as the zoom event, to regroup.
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: [0, 1],
        filterMode: 'none',
        startValue: view.start,
        endValue: view.end,
        minValueSpan: MIN_VIEW_MINUTES,
      },
    ],
    xAxis: [0, 1].map((gridIndex) => ({
      type: 'value' as const,
      gridIndex,
      min: TIMELINE_START,
      max: TIMELINE_END,
      interval: axisInterval(view),
      axisLine: { lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: {
        ...axisText,
        show: gridIndex === 1,
        hideOverlap: true,
        customValues: axisTimes(view),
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
        data: zoom ? zoomLine(zoom, (p) => p.low) : withGaps(day, (s) => s.tremorLow),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        silent: true,
        tooltip: { show: false },
      },
      {
        name: 'Model uncertainty',
        type: 'line',
        data: zoom
          ? zoomLine(zoom, (p) => p.high - p.low)
          : withGaps(day, (s) => s.tremorHigh - s.tremorLow),
        stack: 'uncertainty',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { color: withAlpha(theme.tremor, 0.22) },
        silent: true,
      },
      {
        name: 'Tremor estimate',
        type: 'line',
        data: zoom ? zoomLine(zoom, (p) => p.mean) : withGaps(day, (s) => s.tremor),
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
    // Single windows have no range to show.
    ...(zoom && step < 1
      ? []
      : [
          {
            label: zoom ? `Range within each ${stepName(step)}` : 'Model uncertainty',
            color: theme.tremor,
            mark: 'band' as const,
          },
        ]),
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
