import type { LegendItem } from '@/components/charts/ChartLegend';
import { withAlpha, type ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatHours, formatPercent, formatTimeOfDay } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import { minutesIntoDay } from '../model/days';
import type { CheckIn, DoseEvent, MonitoringDay, SymptomInterval } from '../model/monitoring';

/*
 * The symptom timeline, two panels on one time axis:
 *   top     the OFF likelihood (line, and its range as a band) with the OFF line, the dyskinesia
 *           likelihood, sleep shaded, the doses, and each check-in's answer about movement;
 *   bottom  the tremor estimate on the diary's scale (none, slight, severe), with each check-in's
 *           answer about tremor.
 * Every output is the model's own, on its own scale: nothing is drawn as something it isn't.
 */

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

/** A view of span minutes around a minute, kept inside the waking day. */
export function viewAround(center: number, span: number): TimelineView {
  const whole = TIMELINE_END - TIMELINE_START;
  const width = Math.min(whole, Math.max(MIN_VIEW_MINUTES, span));
  const start = Math.min(TIMELINE_END - width, Math.max(TIMELINE_START, center - width / 2));
  return { start, end: start + width };
}

/** The view zoomed in (factor < 1) or out (factor > 1), around its middle. */
export function zoomView(view: TimelineView, factor: number): TimelineView {
  return viewAround((view.start + view.end) / 2, (view.end - view.start) * factor);
}

export function isWholeDay(view: TimelineView): boolean {
  return view.end - view.start >= TIMELINE_END - TIMELINE_START - 1;
}

/** Asleep from this likelihood: shaded on the timeline. */
export const ASLEEP_FROM = 0.5;

/** The diary's tremor scale, for the axis and the tooltip. */
export const TREMOR_LABELS = ['None', 'Slight', 'Severe'] as const;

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

/** One point of the line: the windows in one step, or an hour scored only as a whole. */
export interface ZoomPoint {
  /** The step's middle, in minutes since midnight. */
  minute: number;
  /** The step's length, in minutes. */
  width: number;
  /** The OFF likelihood: the windows' average, and the lowest and highest of them. */
  off: number;
  offLow: number;
  offHigh: number;
  /** Averages; null when no window in the step has it. */
  dyskinesia: number | null;
  asleep: number | null;
  tremor: number | null;
  /** How many windows; 0 for an hour scored only as a whole (by the phone). */
  windows: number;
}

/** A running average that skips the windows without a value. */
class Mean {
  private sum = 0;
  private count = 0;
  add(value: number | null | undefined) {
    if (value === null || value === undefined) return;
    this.sum += value;
    this.count += 1;
  }
  get value(): number | null {
    return this.count ? this.sum / this.count : null;
  }
}

interface Group {
  off: Mean;
  low: number;
  high: number;
  dyskinesia: Mean;
  asleep: Mean;
  tremor: Mean;
  count: number;
}

/**
 * The day's 10-second windows grouped into the view's steps: the OFF likelihood's average,
 * lowest and highest window, and the other outputs' averages. Hours without windows (scored
 * only as a whole) keep their own point. Only the view and a view's width either side are
 * grouped, so panning shows something at once. Without any windows, each interval is a point.
 */
export function zoomPoints(day: MonitoringDay, view: TimelineView): ZoomPoint[] {
  const scores = day.windows;
  const step = stepFor(view);
  const margin = view.end - view.start;
  const groups = new Map<number, Group>();
  const hoursWithWindows = new Set<number>();
  scores?.offsets.forEach((offset, i) => {
    const minute = offset / 60;
    hoursWithWindows.add(Math.floor(minute / 60));
    if (minute < view.start - margin || minute >= view.end + margin) return;
    const off = scores.off[i] ?? 0;
    const key = Math.floor(minute / step + 1e-9);
    let group = groups.get(key);
    if (!group) {
      group = {
        off: new Mean(),
        low: off,
        high: off,
        dyskinesia: new Mean(),
        asleep: new Mean(),
        tremor: new Mean(),
        count: 0,
      };
      groups.set(key, group);
    }
    group.off.add(off);
    group.low = Math.min(group.low, off);
    group.high = Math.max(group.high, off);
    group.dyskinesia.add(scores.dyskinesia[i]);
    group.asleep.add(scores.asleep[i]);
    group.tremor.add(scores.tremor[i]);
    group.count += 1;
  });
  const points: ZoomPoint[] = [...groups].map(([key, group]) => ({
    minute: (key + 0.5) * step,
    width: step,
    off: group.off.value ?? 0,
    offLow: group.low,
    offHigh: group.high,
    dyskinesia: group.dyskinesia.value,
    asleep: group.asleep.value,
    tremor: group.tremor.value,
    windows: group.count,
  }));
  for (const interval of day.symptoms) {
    const start = minutesIntoDay(interval.start, day.timezone);
    if (hoursWithWindows.has(Math.floor(start / 60))) continue;
    points.push({
      minute: start + day.intervalMinutes / 2,
      width: day.intervalMinutes,
      off: interval.off,
      offLow: interval.offLow,
      offHigh: interval.offHigh,
      dyskinesia: interval.dyskinesia,
      asleep: interval.asleep,
      tremor: interval.tremor,
      windows: 0,
    });
  }
  return points.sort((a, b) => a.minute - b.minute);
}

/** Whether two neighbouring points are apart: a gap where the watch was off. */
function apart(previous: ZoomPoint, point: ZoomPoint): boolean {
  return point.minute - previous.minute > (point.width + previous.width) * 0.75;
}

/** Line data from the points, with a break wherever the watch was off or the value is missing. */
function line(
  points: ZoomPoint[],
  value: (point: ZoomPoint) => number | null,
): (number | null)[][] {
  const data: (number | null)[][] = [];
  let previous: ZoomPoint | null = null;
  for (const point of points) {
    if (previous && apart(previous, point)) data.push([previous.minute + previous.width / 2, null]);
    data.push([point.minute, value(point)]);
    previous = point;
  }
  return data;
}

/** The stretches the model thinks the patient asleep, as [from, to] minutes, for shading. */
export function asleepStretches(points: ZoomPoint[]): [number, number][] {
  const stretches: [number, number][] = [];
  let previous: ZoomPoint | null = null;
  for (const point of points) {
    const asleep = point.asleep !== null && point.asleep >= ASLEEP_FROM;
    const from = point.minute - point.width / 2;
    const to = point.minute + point.width / 2;
    const last = stretches[stretches.length - 1];
    if (asleep && last && previous && !apart(previous, point) && last[1] >= from - 1e-9)
      last[1] = to;
    else if (asleep) stretches.push([from, to]);
    previous = point;
  }
  return stretches;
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

export type DoseState = 'taken' | 'late' | 'skipped' | 'missed' | 'upcoming';

/** A dose taken more than this long after it was due is late. */
export const LATE_AFTER_MINUTES = 30;

export interface PlacedDose {
  dose: DoseEvent;
  state: DoseState;
  /** Where it goes on the timeline: when it was taken, or when it was due. */
  minute: number;
  /** "7 am", or "Extra dose" for one outside the schedule. */
  time: string;
  /** What the timeline shows by the dose: "7 am", "7 am late", "7 am skipped" (the table says how late). */
  label: string;
  /** Minutes after it was due that it was taken (negative: early); null if not taken or extra. */
  minutesLate: number | null;
}

/** Each dose with whether it was taken on time or late, skipped, missed, or is still to come today. */
export function placeDoses(day: MonitoringDay, now: Date): PlacedDose[] {
  const nowMinute = day.complete ? Number.POSITIVE_INFINITY : minutesIntoDay(now, day.timezone);
  return day.doses.map((dose) => {
    const due = dose.scheduledFor === null ? null : clockMinutes(dose.scheduledFor);
    const time = dose.scheduledFor === null ? 'Extra dose' : formatTimeOfDay(due ?? 0);
    if (dose.takenAt) {
      const minute = minutesIntoDay(dose.takenAt, day.timezone);
      const minutesLate = due === null ? null : Math.round(minute - due);
      const late = minutesLate !== null && minutesLate > LATE_AFTER_MINUTES;
      return {
        dose,
        state: late ? 'late' : 'taken',
        minute,
        time,
        label: late ? `${time} late` : time,
        minutesLate,
      };
    }
    if (dose.skipped) {
      return {
        dose,
        state: 'skipped',
        minute: due ?? 0,
        time,
        label: `${time} skipped`,
        minutesLate: null,
      };
    }
    // An hour's grace, as for adherence: a dose isn't missed until then.
    const missed = due !== null && due + 60 <= nowMinute;
    return {
      dose,
      state: missed ? 'missed' : 'upcoming',
      minute: due ?? 0,
      time,
      label: missed ? `${time} missed` : time,
      minutesLate: null,
    };
  });
}

/** "45 min", "1 h 20 min" */
function formatLateness(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** Hours at or over the OFF line, from the intervals the watch recorded. */
export function offHours(day: MonitoringDay): number {
  const off = day.symptoms.filter((s) => s.off >= day.offCutoff).length;
  return (off * day.intervalMinutes) / 60;
}

/** The movement answer of a check-in, as the patient chose it. */
export function kinesiaAnswer(kinesia: number | null, asleep: boolean | null): string | null {
  if (asleep) return 'Asleep';
  if (kinesia === null) return null;
  const level = ['', 'Slight', 'Discomforting', 'Severe'][Math.abs(kinesia)] ?? '';
  if (kinesia === 0) return 'Good (ON)';
  return kinesia < 0 ? `${level} akinesia (OFF)` : `${level} dyskinesia`;
}

/** A check-in placed on the timeline: when, and where each of its answers goes. */
export interface PlacedCheckIn {
  checkIn: CheckIn;
  minute: number;
  answered: boolean;
  /** On the top panel: OFF at the top, good at the bottom, dyskinesia in between; asked only: the middle. */
  state: number;
  /** On the tremor panel: the answer, or null. */
  tremor: number | null;
}

export function placeCheckIns(day: MonitoringDay): PlacedCheckIn[] {
  return day.checkIns.map((checkIn) => {
    const answered = checkIn.answeredAt !== null;
    const minute = minutesIntoDay(checkIn.answeredAt ?? checkIn.requestedAt, day.timezone);
    const kinesia = checkIn.asleep ? null : checkIn.kinesia;
    const state = kinesia === null ? 0.5 : kinesia < 0 ? 1 : kinesia > 0 ? 0.25 : 0;
    return { checkIn, minute, answered, state, tremor: answered ? checkIn.tremor : null };
  });
}

export interface TimelineChart {
  option: ChartOption;
  label: string;
  legend: LegendItem[];
}

const pct = (value: number | null) => (value === null ? 'n/a' : formatPercent(value));

/**
 * The day's chart. With the day's 10-second windows, the lines are their average per step and the
 * band their range, the step set by how far the view is zoomed in (stepFor); without them, the
 * intervals as the Backend gives them, with the model's spread as the band.
 */
export function timelineChart(
  day: MonitoringDay,
  dayLabel: string,
  now: Date,
  theme: ChartTheme,
  view: TimelineView = WHOLE_DAY,
): TimelineChart {
  const windowed = day.windows !== null && day.windows.offsets.length > 0;
  const points = zoomPoints(day, view);
  const step = windowed ? stepFor(view) : day.intervalMinutes;
  const doses = placeDoses(day, now);
  const checkIns = placeCheckIns(day);
  const recordedHours = (day.symptoms.length * day.intervalMinutes) / 60;
  const taken = doses.filter((d) => d.state === 'taken' || d.state === 'late').length;
  const due = doses.filter((d) => d.state !== 'upcoming').length;
  const hasTremor = points.some((p) => p.tremor !== null);
  const hasDyskinesia = points.some((p) => p.dyskinesia !== null);
  const sleep = asleepStretches(points);
  // Tremor has its own colour: violet is the OFF likelihood, pink dyskinesia, amber the doses.
  const tremorColor = theme.palette[4] ?? theme.ink;

  const label =
    day.symptoms.length === 0
      ? `Symptom timeline, ${dayLabel}: no watch data.`
      : `Symptom timeline, ${dayLabel}: over the OFF line for ${formatHours(offHours(day))} ` +
        `of ${formatHours(recordedHours)} recorded. ${taken} of ${due} doses due so far taken.`;

  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const markLineBase = { silent: true, symbol: ['none', 'none'], animation: false };

  // Taken: solid amber (a late one dotted); skipped: dashed grey; missed: dashed red; to come: faint.
  const doseColor: Record<DoseState, string> = {
    taken: theme.dose,
    late: theme.dose,
    skipped: theme.inkMuted,
    missed: theme.missed,
    upcoming: theme.dose,
  };
  // A label close to the one before it (within a twentieth of the view) goes a line higher, so
  // two doses taken near each other don't print over each other.
  const near = (view.end - view.start) / 20;
  const raised = new Set<PlacedDose>();
  [...doses]
    .sort((a, b) => a.minute - b.minute)
    .reduce<PlacedDose | null>((previous, placed) => {
      if (previous && placed.minute - previous.minute < near && !raised.has(previous)) {
        raised.add(placed);
      }
      return placed;
    }, null);
  const doseLines = doses.map((placed) => ({
    xAxis: placed.minute,
    lineStyle: {
      color: doseColor[placed.state],
      type:
        placed.state === 'taken'
          ? ('solid' as const)
          : placed.state === 'late'
            ? ('dotted' as const)
            : ('dashed' as const),
      width: 2,
      opacity: placed.state === 'upcoming' ? 0.6 : 1,
    },
    label: {
      formatter: placed.label,
      position: 'end' as const,
      distance: raised.has(placed) ? 16 : 5,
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

  /** The check-in nearest a minute (within 3 minutes), for the tooltip. */
  const checkInAt = (minute: number) =>
    checkIns.find((c) => Math.abs(c.minute - minute) <= Math.max(3, step / 2));

  const checkInText = (placed: PlacedCheckIn, point: ZoomPoint | undefined) => {
    const c = placed.checkIn;
    const when = escapeHtml(formatTimeOfDay(Math.floor(placed.minute)));
    if (!placed.answered) return `<br/><strong>Check-in</strong> asked at ${when}, not answered`;
    const movement = kinesiaAnswer(c.kinesia, c.asleep);
    const tremor = c.tremor === null ? null : TREMOR_LABELS[c.tremor];
    const said = [movement, tremor && `${tremor.toLowerCase()} tremor`].filter(Boolean).join(', ');
    const model = point
      ? ` · the model: OFF ${pct(point.off)}` +
        (point.tremor === null ? '' : `, tremor ${point.tremor.toFixed(1)}`)
      : '';
    return `<br/><strong>Check-in</strong> at ${when}: ${escapeHtml(said || 'answered')}${model}`;
  };

  const option: ChartOption = {
    animation: false,
    textStyle: { fontFamily: theme.fontFamily },
    grid: [
      { top: 40, left: 44, right: 12, height: 160 },
      { top: 226, left: 44, right: 12, height: 64 },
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
        const point = nearestPoint(points, minute);
        const placed = checkInAt(minute);
        const time = escapeHtml(
          clockTime(point ? point.minute - point.width / 2 : minute, windowed && step < 1),
        );
        if (!point) return `${time}<br/>Watch not worn${placed ? checkInText(placed, point) : ''}`;
        const range =
          point.windows > 1
            ? ` (${pct(point.offLow)} to ${pct(point.offHigh)} over ${point.windows} windows)`
            : '';
        const asleep =
          point.asleep !== null && point.asleep >= ASLEEP_FROM
            ? `<br/>Asleep <strong>${pct(point.asleep)}</strong>`
            : '';
        return (
          `<strong>${time}</strong><br/>` +
          `OFF likelihood <strong>${pct(point.off)}</strong>${range}` +
          (point.dyskinesia === null
            ? ''
            : `<br/>Dyskinesia likelihood <strong>${pct(point.dyskinesia)}</strong>`) +
          (point.tremor === null
            ? ''
            : `<br/>Tremor estimate <strong>${point.tremor.toFixed(1)}</strong> of 2`) +
          asleep +
          (placed ? checkInText(placed, point) : '')
        );
      },
    },
    // Scroll or pinch to zoom, drag to pan, or move the slider under the chart; the view comes
    // back in, as the zoom event, to regroup.
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: [0, 1],
        filterMode: 'none',
        startValue: view.start,
        endValue: view.end,
        minValueSpan: MIN_VIEW_MINUTES,
      },
      {
        type: 'slider',
        xAxisIndex: [0, 1],
        filterMode: 'none',
        startValue: view.start,
        endValue: view.end,
        minValueSpan: MIN_VIEW_MINUTES,
        top: 318,
        left: 44,
        right: 12,
        height: 16,
        showDetail: false,
        brushSelect: false,
        showDataShadow: false,
        borderColor: theme.gridLine,
        backgroundColor: 'transparent',
        fillerColor: withAlpha(theme.tremor, 0.18),
        handleStyle: { color: theme.surface, borderColor: theme.tremor },
        moveHandleSize: 0,
        textStyle: { color: theme.inkMuted },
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
        max: 1,
        interval: 0.25,
        axisLabel: { ...axisText, formatter: (value: number) => formatPercent(value) },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 2,
        interval: 1,
        axisLabel: {
          ...axisText,
          formatter: (value: number) => TREMOR_LABELS[value] ?? '',
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
    ],
    series: [
      // The OFF likelihood's range: an invisible line at the low end, and the band stacked on it.
      {
        name: 'band-low',
        type: 'line',
        data: line(points, (p) => p.offLow),
        stack: 'range',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        silent: true,
        tooltip: { show: false },
      },
      {
        name: 'OFF range',
        type: 'line',
        data: line(points, (p) => p.offHigh - p.offLow),
        stack: 'range',
        symbol: 'none',
        lineStyle: { opacity: 0 },
        areaStyle: { color: withAlpha(theme.tremor, 0.2) },
        silent: true,
      },
      {
        name: 'OFF likelihood',
        type: 'line',
        data: line(points, (p) => p.off),
        symbol: 'none',
        lineStyle: { color: theme.tremor, width: 2, cap: 'round', join: 'round' },
        itemStyle: { color: theme.tremor },
        markLine: {
          ...markLineBase,
          data: [
            {
              yAxis: day.offCutoff,
              lineStyle: { color: theme.inkMuted, type: 'dashed', width: 1 },
              // Named in the legend: a label on the line would collide with the data.
              label: { show: false },
            },
            ...doseLines,
            ...nowLine,
          ],
        },
        // Sleep, shaded behind the lines.
        markArea: {
          silent: true,
          itemStyle: { color: withAlpha(theme.inkMuted, 0.12) },
          data: sleep.map(([from, to]) => [{ xAxis: from }, { xAxis: to }]),
        },
      },
      ...(hasDyskinesia
        ? [
            {
              name: 'Dyskinesia likelihood',
              type: 'line' as const,
              data: line(points, (p) => p.dyskinesia),
              symbol: 'none',
              lineStyle: { color: theme.dyskinesia, width: 2 },
              itemStyle: { color: theme.dyskinesia },
            },
          ]
        : []),
      {
        name: 'Check-in',
        type: 'scatter',
        data: checkIns.map((c) => ({
          value: [c.minute, c.state],
          itemStyle: c.answered
            ? {
                color: c.state === 1 ? theme.tremor : theme.ink,
                borderColor: theme.ink,
                borderWidth: 2,
              }
            : { color: theme.surface, borderColor: theme.ink, borderWidth: 2 },
        })),
        symbol: 'circle',
        symbolSize: 10,
        z: 5,
      },
      {
        name: 'Tremor estimate',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: line(points, (p) => p.tremor),
        symbol: 'none',
        lineStyle: { color: tremorColor, width: 2 },
        itemStyle: { color: tremorColor },
        areaStyle: { color: withAlpha(tremorColor, 0.12) },
      },
      {
        name: 'Check-in tremor',
        type: 'scatter',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: checkIns.filter((c) => c.tremor !== null).map((c) => [c.minute, c.tremor]),
        symbol: 'diamond',
        symbolSize: 10,
        itemStyle: { color: theme.surface, borderColor: theme.ink, borderWidth: 2 },
        z: 5,
      },
    ],
  };

  const legend: LegendItem[] = [
    { label: 'OFF likelihood', color: theme.tremor, mark: 'line' },
    // Single windows have no range to show.
    ...(windowed && step < 1
      ? []
      : [
          {
            label: windowed ? `Range within each ${stepName(step)}` : 'Model uncertainty',
            color: theme.tremor,
            mark: 'band' as const,
          },
        ]),
    { label: 'OFF line', color: theme.inkMuted, mark: 'dashed' },
    ...(hasDyskinesia
      ? [{ label: 'Dyskinesia likelihood', color: theme.dyskinesia, mark: 'line' as const }]
      : []),
    ...(hasTremor
      ? [{ label: 'Tremor estimate (0–2)', color: tremorColor, mark: 'line' as const }]
      : []),
    ...(sleep.length ? [{ label: 'Asleep', color: theme.inkMuted, mark: 'band' as const }] : []),
    { label: 'Dose taken', color: theme.dose, mark: 'line' },
    ...(doses.some((d) => d.state === 'late')
      ? [
          {
            label: `Taken over ${LATE_AFTER_MINUTES} min late`,
            color: theme.dose,
            mark: 'dashed' as const,
          },
        ]
      : []),
    ...(doses.some((d) => d.state === 'skipped')
      ? [{ label: 'Dose skipped', color: theme.inkMuted, mark: 'dashed' as const }]
      : []),
    ...(doses.some((d) => d.state === 'missed')
      ? [{ label: 'Dose missed', color: theme.missed, mark: 'dashed' as const }]
      : []),
    ...(doses.some((d) => d.state === 'upcoming')
      ? [{ label: 'Dose to come', color: theme.dose, mark: 'dashed' as const }]
      : []),
    { label: 'Check-in: answered (filled), asked (ring)', color: theme.ink, mark: 'ring' },
  ];

  return { option, label, legend };
}

export interface TimelineHour {
  hour: string;
  /** Average OFF likelihood, or null if the watch was off all hour. */
  off: number | null;
  /** Average tremor estimate (0–2), or null. */
  tremor: number | null;
  /** Highest dyskinesia likelihood, or null. */
  dyskinesia: number | null;
  doses: string[];
  /** The check-ins answered that hour, as the patient answered them. */
  checkIns: string[];
}

const average = (values: number[]) =>
  values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

/** The day hour by hour, for the table view. */
export function timelineHours(day: MonitoringDay, now: Date): TimelineHour[] {
  const doses = placeDoses(day, now);
  const checkIns = placeCheckIns(day);
  const hours: TimelineHour[] = [];
  for (let start = TIMELINE_START; start < TIMELINE_END; start += 60) {
    const inHour: SymptomInterval[] = day.symptoms.filter((s) => {
      const minute = minutesIntoDay(s.start, day.timezone);
      return minute >= start && minute < start + 60;
    });
    const tremors = inHour.flatMap((s) => (s.tremor === null ? [] : [s.tremor]));
    const dyskinesia = inHour.flatMap((s) => (s.dyskinesia === null ? [] : [s.dyskinesia]));
    const off = average(inHour.map((s) => s.off));
    const tremor = average(tremors);
    hours.push({
      hour: formatTimeOfDay(start),
      off: off === null ? null : Math.round(off * 100) / 100,
      tremor: tremor === null ? null : Math.round(tremor * 10) / 10,
      dyskinesia: dyskinesia.length ? Math.max(...dyskinesia) : null,
      doses: doses
        .filter((d) => d.minute >= start && d.minute < start + 60)
        .map((d) => {
          const takenAt = d.dose.takenAt
            ? formatTimeOfDay(minutesIntoDay(d.dose.takenAt, day.timezone))
            : '';
          const when =
            d.state === 'taken'
              ? `taken ${takenAt}`
              : d.state === 'late'
                ? `taken ${takenAt}, ${formatLateness(d.minutesLate ?? 0)} late`
                : d.state === 'skipped'
                  ? 'skipped'
                  : d.state === 'missed'
                    ? 'missed'
                    : 'to come';
          return `${d.dose.medicineName} (${d.time}): ${when}`;
        }),
      checkIns: checkIns
        .filter((c) => c.answered && c.minute >= start && c.minute < start + 60)
        .map((c) => {
          const movement = kinesiaAnswer(c.checkIn.kinesia, c.checkIn.asleep);
          const tremorAnswer = c.checkIn.tremor === null ? null : TREMOR_LABELS[c.checkIn.tremor];
          return [movement, tremorAnswer && `${tremorAnswer.toLowerCase()} tremor`]
            .filter(Boolean)
            .join(', ');
        }),
    });
  }
  return hours;
}
