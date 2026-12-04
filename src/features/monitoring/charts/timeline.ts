import type { LegendItem } from '@/components/charts/ChartLegend';
import { withAlpha, type ChartTheme } from '@/components/charts/theme';
import type { ChartOption } from '@/components/charts/types';
import { formatHours, formatPercent, formatTimeOfDay } from '@/lib/format';
import { escapeHtml } from '@/lib/html';
import { addDays, dayIn, daysBetween, formatWeekday, minutesIntoDay } from '../model/days';
import type { CheckIn, DoseEvent, MonitoringDay, SymptomInterval } from '../model/monitoring';

/*
 * The symptom timeline: the last days on one time axis, three panels stacked on it:
 *   lanes   the doses (taken, late, skipped, missed, to come) and the check-ins, coloured by
 *           what the patient answered; each day's name and OFF hours above them;
 *   main    the tremor estimate on the diary's scale (none, slight, severe), its range as a band
 *           once a day or less is in view, and each check-in's answer about tremor;
 *   below   the chance of being OFF, with the OFF line, and the chance of dyskinesia.
 *   Sleep and the nights are shaded on both.
 * The axis is in minutes from the first day's midnight, in the patient's time zone: a day's 7 am
 * is (day − first day) × 1440 + 420. Every output is the model's own, on its own scale.
 */

export const DAY_MINUTES = 24 * 60;

/** The waking part of each day, in minutes since midnight: 6 am to 11 pm. The rest is night. */
export const TIMELINE_START = 6 * 60;
export const TIMELINE_END = 23 * 60;

/** The days on the axis: from firstDay, dayCount of them; those loaded so far, in any order. */
export interface TimelineRange {
  firstDay: string;
  dayCount: number;
  days: readonly MonitoringDay[];
}

/** One day on its own, or a range of them. */
export type TimelineData = MonitoringDay | TimelineRange;

export function asRange(data: TimelineData): TimelineRange {
  return 'symptoms' in data ? { firstDay: data.day, dayCount: 1, days: [data] } : data;
}

/** Where a day's midnight is on the axis. */
function dayStart(range: TimelineRange, day: string): number {
  return daysBetween(range.firstDay, day) * DAY_MINUTES;
}

/** Where a moment is on the axis, in the patient's time zone. */
function axisMinute(range: TimelineRange, date: Date, timeZone: string): number {
  return dayStart(range, dayIn(date, timeZone)) + minutesIntoDay(date, timeZone);
}

/** The part of the axis in view, in minutes from the first day's midnight. */
export interface TimelineView {
  start: number;
  end: number;
}

/** The waking hours of the index-th day on the axis (0 is the first). */
export function dayView(index: number): TimelineView {
  const base = index * DAY_MINUTES;
  return { start: base + TIMELINE_START, end: base + TIMELINE_END };
}

/** One day's waking hours, on a one-day axis. */
export const WHOLE_DAY: TimelineView = dayView(0);

/** All the days on the axis: the first's 6 am to the last's 11 pm. */
export function wholeRange(dayCount: number): TimelineView {
  return { start: TIMELINE_START, end: (Math.max(1, dayCount) - 1) * DAY_MINUTES + TIMELINE_END };
}

/** Which day (0 is the first) a minute of the axis falls in, kept to the days there are. */
export function dayIndexAt(minute: number, dayCount: number): number {
  return Math.min(dayCount - 1, Math.max(0, Math.floor(minute / DAY_MINUTES)));
}

/** The narrowest view: a couple of minutes, about a dozen 10-second windows. */
export const MIN_VIEW_MINUTES = 2;

/** Wider than this, the timeline shows days: no range band, no dose lines or dose labels. */
export const MULTI_DAY_FROM = 1.2 * DAY_MINUTES;

/** A view of span minutes around a minute, kept inside the bounds (one day by default). */
export function viewAround(
  center: number,
  span: number,
  bounds: TimelineView = WHOLE_DAY,
): TimelineView {
  const whole = bounds.end - bounds.start;
  const width = Math.min(whole, Math.max(MIN_VIEW_MINUTES, span));
  const start = Math.min(bounds.end - width, Math.max(bounds.start, center - width / 2));
  return { start, end: start + width };
}

/** The view zoomed in (factor < 1) or out (factor > 1), around its middle. */
export function zoomView(
  view: TimelineView,
  factor: number,
  bounds: TimelineView = WHOLE_DAY,
): TimelineView {
  return viewAround((view.start + view.end) / 2, (view.end - view.start) * factor, bounds);
}

/** The view moved by `by` minutes (back when negative), kept inside the bounds. */
export function panView(view: TimelineView, by: number, bounds: TimelineView): TimelineView {
  return viewAround((view.start + view.end) / 2 + by, view.end - view.start, bounds);
}

/** What a drag on the week strip does: move the view, or pull one of its edges. */
export type DragKind = 'move' | 'start' | 'end';

/**
 * Where a drag on the strip takes the view: moved whole, or one edge pulled (never narrower than
 * the smallest view, never outside the days).
 */
export function dragView(
  kind: DragKind,
  from: TimelineView,
  byMinutes: number,
  bounds: TimelineView,
): TimelineView {
  if (kind === 'move') {
    return viewAround((from.start + from.end) / 2 + byMinutes, from.end - from.start, bounds);
  }
  if (kind === 'start') {
    const start = Math.min(
      from.end - MIN_VIEW_MINUTES,
      Math.max(bounds.start, from.start + byMinutes),
    );
    return { start, end: from.end };
  }
  const end = Math.max(from.start + MIN_VIEW_MINUTES, Math.min(bounds.end, from.end + byMinutes));
  return { start: from.start, end };
}

/** The view zoomed by `factor` (under 1 is in) around a minute, which stays where it is. */
export function zoomAround(
  view: TimelineView,
  minute: number,
  factor: number,
  bounds: TimelineView,
): TimelineView {
  const span = view.end - view.start;
  const next = Math.min(bounds.end - bounds.start, Math.max(MIN_VIEW_MINUTES, span * factor));
  const start = minute - ((minute - view.start) * next) / span;
  return viewAround(start + next / 2, next, bounds);
}

export function isWholeDay(view: TimelineView): boolean {
  return view.end - view.start >= TIMELINE_END - TIMELINE_START - 1;
}

/** The same view, to the minute. */
export function sameView(a: TimelineView, b: TimelineView): boolean {
  return Math.abs(a.start - b.start) < 1 && Math.abs(a.end - b.end) < 1;
}

/** The nights between the days, as [from, to] minutes: 11 pm to the next 6 am. */
export function nights(dayCount: number): [number, number][] {
  return Array.from({ length: Math.max(0, dayCount - 1) }, (_, i) => [
    i * DAY_MINUTES + TIMELINE_END,
    (i + 1) * DAY_MINUTES + TIMELINE_START,
  ]);
}

/** Asleep from this likelihood: shaded on the timeline. */
export const ASLEEP_FROM = 0.5;

/** The diary's tremor scale, for the axis and the tooltip. */
export const TREMOR_LABELS = ['None', 'Slight', 'Severe'] as const;

/**
 * How finely the windows are grouped, in minutes, for how much is in view: the week by the hour,
 * a day in 10-minute steps, down to each 10-second window on its own.
 */
export function stepFor(view: TimelineView): number {
  const span = view.end - view.start;
  if (span > 4 * DAY_MINUTES) return 60;
  if (span > MULTI_DAY_FROM) return 30;
  if (span > 6 * 60) return 10;
  if (span > 2 * 60) return 5;
  if (span > 30) return 1;
  return 1 / 6;
}

/** "hour", "10 minutes", "minute", "10-second window" */
export function stepName(step: number): string {
  if (step < 1) return '10-second window';
  if (step === 60) return 'hour';
  return step === 1 ? 'minute' : `${step} minutes`;
}

/** One point of the line: the windows in one step, or an hour scored only as a whole. */
export interface ZoomPoint {
  /** The step's middle, on the axis. */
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
  /** The lowest and highest window's tremor; the same as tremor for an hour scored as a whole. */
  tremorLow: number | null;
  tremorHigh: number | null;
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
  tremorLow: number | null;
  tremorHigh: number | null;
  count: number;
}

/**
 * The days' 10-second windows grouped into the view's steps: the OFF likelihood's average,
 * lowest and highest window, and the other outputs' averages. Hours without windows (scored
 * only as a whole) keep their own point. Only the view and a view's width either side are
 * grouped, so panning shows something at once. Without any windows, each interval is a point.
 */
export function zoomPoints(data: TimelineData, view: TimelineView): ZoomPoint[] {
  const range = asRange(data);
  const step = stepFor(view);
  const margin = view.end - view.start;
  const groups = new Map<number, Group>();
  const hoursWithWindows = new Set<number>();
  for (const day of range.days) {
    const scores = day.windows;
    if (!scores) continue;
    const base = dayStart(range, day.day);
    scores.offsets.forEach((offset, i) => {
      const minute = base + offset / 60;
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
          tremorLow: null,
          tremorHigh: null,
          count: 0,
        };
        groups.set(key, group);
      }
      group.off.add(off);
      group.low = Math.min(group.low, off);
      group.high = Math.max(group.high, off);
      group.dyskinesia.add(scores.dyskinesia[i]);
      group.asleep.add(scores.asleep[i]);
      const tremor = scores.tremor[i];
      group.tremor.add(tremor);
      if (tremor !== null && tremor !== undefined) {
        group.tremorLow = Math.min(group.tremorLow ?? tremor, tremor);
        group.tremorHigh = Math.max(group.tremorHigh ?? tremor, tremor);
      }
      group.count += 1;
    });
  }
  const points: ZoomPoint[] = [...groups].map(([key, group]) => ({
    minute: (key + 0.5) * step,
    width: step,
    off: group.off.value ?? 0,
    offLow: group.low,
    offHigh: group.high,
    dyskinesia: group.dyskinesia.value,
    asleep: group.asleep.value,
    tremor: group.tremor.value,
    tremorLow: group.tremorLow,
    tremorHigh: group.tremorHigh,
    windows: group.count,
  }));
  for (const day of range.days) {
    for (const interval of day.symptoms) {
      const start = axisMinute(range, interval.start, day.timezone);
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
        tremorLow: interval.tremor,
        tremorHigh: interval.tremor,
        windows: 0,
      });
    }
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

const timeOfDay = (minute: number) => ((minute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;

/** "2:14 pm", with the seconds once a view is down to 10-second windows: "2:14:30 pm". */
function clockTime(minute: number, withSeconds: boolean): string {
  const inDay = timeOfDay(minute);
  if (!withSeconds) return formatTimeOfDay(Math.floor(inDay));
  const seconds = Math.round((inDay - Math.floor(inDay)) * 60) % 60;
  const [time = '', suffix = ''] = formatTimeOfDay(Math.floor(inDay)).split(' ');
  const hhmm = time.includes(':') ? time : `${time}:00`;
  return `${hhmm}:${String(seconds).padStart(2, '0')} ${suffix}`;
}

/** Axis label spacing, in minutes, for the span in view. */
function axisInterval(view: TimelineView): number {
  const span = view.end - view.start;
  if (span > 4 * DAY_MINUTES) return 720;
  if (span > MULTI_DAY_FROM) return 360;
  if (span > 6 * 60) return 120;
  if (span > 2 * 60) return 30;
  if (span > 30) return 10;
  if (span > 8) return 2;
  return 1;
}

/**
 * Where the time labels go: on round times (every 2 hours, 30 minutes, ...) within the view,
 * rather than counted from wherever a zoom happens to start. Over several days, not on the
 * midnights: those are the day lines.
 */
export function axisTimes(view: TimelineView): number[] {
  const every = axisInterval(view);
  const multiDay = view.end - view.start > MULTI_DAY_FROM;
  const times: number[] = [];
  for (let minute = Math.ceil(view.start / every) * every; minute <= view.end; minute += every) {
    if (!(multiDay && minute % DAY_MINUTES === 0)) times.push(minute);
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
  /** The day it is on, "YYYY-MM-DD", and that day's time zone. */
  day: string;
  timezone: string;
  state: DoseState;
  /** Where it goes on the axis: when it was taken, or when it was due. */
  minute: number;
  /** "7 am", or "Extra dose" for one outside the schedule. */
  time: string;
  /** What the timeline shows by the dose: "7 am", "7 am late", "7 am skipped" (the table says how late). */
  label: string;
  /** Minutes after it was due that it was taken (negative: early); null if not taken or extra. */
  minutesLate: number | null;
}

/** Each dose with whether it was taken on time or late, skipped, missed, or is still to come today. */
export function placeDoses(data: TimelineData, now: Date): PlacedDose[] {
  const range = asRange(data);
  return range.days.flatMap((day) => {
    const base = dayStart(range, day.day);
    const nowMinute = day.complete
      ? Number.POSITIVE_INFINITY
      : axisMinute(range, now, day.timezone);
    return day.doses.map((dose): PlacedDose => {
      const due = dose.scheduledFor === null ? null : base + clockMinutes(dose.scheduledFor);
      const time =
        dose.scheduledFor === null
          ? 'Extra dose'
          : formatTimeOfDay(clockMinutes(dose.scheduledFor));
      const where = { dose, day: day.day, timezone: day.timezone, time };
      if (dose.takenAt) {
        const minute = axisMinute(range, dose.takenAt, day.timezone);
        const minutesLate = due === null ? null : Math.round(minute - due);
        const late = minutesLate !== null && minutesLate > LATE_AFTER_MINUTES;
        return {
          ...where,
          state: late ? 'late' : 'taken',
          minute,
          label: late ? `${time} late` : time,
          minutesLate,
        };
      }
      if (dose.skipped) {
        return {
          ...where,
          state: 'skipped',
          minute: due ?? base,
          label: `${time} skipped`,
          minutesLate: null,
        };
      }
      // An hour's grace, as for adherence: a dose isn't missed until then.
      const missed = due !== null && due + 60 <= nowMinute;
      return {
        ...where,
        state: missed ? 'missed' : 'upcoming',
        minute: due ?? base,
        label: missed ? `${time} missed` : time,
        minutesLate: null,
      };
    });
  });
}

/** "45 min", "1 h 20 min" */
function formatLateness(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** "Levodopa/Carbidopa (7 am): taken 7:25 am, 1 h 5 min late", for the table and the tooltip. */
function describeDose(placed: PlacedDose): string {
  const takenAt = placed.dose.takenAt
    ? formatTimeOfDay(minutesIntoDay(placed.dose.takenAt, placed.timezone))
    : '';
  const when =
    placed.state === 'taken'
      ? `taken ${takenAt}`
      : placed.state === 'late'
        ? `taken ${takenAt}, ${formatLateness(placed.minutesLate ?? 0)} late`
        : placed.state === 'skipped'
          ? 'skipped'
          : placed.state === 'missed'
            ? 'missed'
            : 'to come';
  return `${placed.dose.medicineName} (${placed.time}): ${when}`;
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

/** What a check-in's dot says: how the patient felt, or that they didn't answer. */
export type CheckInAnswer = 'off' | 'dyskinesia' | 'fine' | 'asleep' | 'unanswered';

/** A check-in placed on the timeline: when, and what it says. */
export interface PlacedCheckIn {
  checkIn: CheckIn;
  minute: number;
  answered: boolean;
  answer: CheckInAnswer;
  /** On the tremor panel: the answer, or null. */
  tremor: number | null;
}

export function placeCheckIns(data: TimelineData): PlacedCheckIn[] {
  const range = asRange(data);
  return range.days.flatMap((day) =>
    day.checkIns.map((checkIn) => {
      const answered = checkIn.answeredAt !== null;
      const minute = axisMinute(range, checkIn.answeredAt ?? checkIn.requestedAt, day.timezone);
      const kinesia = checkIn.kinesia;
      const answer: CheckInAnswer = !answered
        ? 'unanswered'
        : checkIn.asleep
          ? 'asleep'
          : kinesia !== null && kinesia < 0
            ? 'off'
            : kinesia !== null && kinesia > 0
              ? 'dyskinesia'
              : 'fine';
      return { checkIn, minute, answered, answer, tremor: answered ? checkIn.tremor : null };
    }),
  );
}

export interface TimelineChart {
  option: ChartOption;
  label: string;
  /** The lines and shading. */
  legend: LegendItem[];
  /** The marks in the two lanes above the chart. */
  doseLegend: LegendItem[];
  checkInLegend: LegendItem[];
}

export interface TimelineOptions {
  /** The part of the axis shown; all of it by default. */
  view?: TimelineView;
  /** What a day is called on the chart: "Today", "Mon 19 Oct" (by default the date). */
  dayName?: (day: string) => string;
}

const pct = (value: number | null) => (value === null ? 'n/a' : formatPercent(value));

/** A pill for a dose, a cross for a skipped one (SVG paths, sized by the symbol size). */
const PILL = 'path://M4,0H10A4,4,0,0,1,10,8H4A4,4,0,0,1,4,0Z';
const CROSS = 'path://M1,1L9,9M9,1L1,9';

/** The two lanes, bottom to top. */
const LANES = ['Check-ins', 'Doses'] as const;

/**
 * The chart. With the days' 10-second windows, the lines are their average per step and the band
 * their range, the step set by how far the view is zoomed in (stepFor); without them, the
 * intervals as the Backend gives them, with the model's spread as the band.
 */
export function timelineChart(
  data: TimelineData,
  now: Date,
  theme: ChartTheme,
  { view, dayName = formatWeekday }: TimelineOptions = {},
): TimelineChart {
  const range = asRange(data);
  const bounds = wholeRange(range.dayCount);
  const shown = view ?? bounds;
  const span = shown.end - shown.start;
  const multiDay = span > MULTI_DAY_FROM;
  const windowed = range.days.some((d) => d.windows !== null && d.windows.offsets.length > 0);
  const points = zoomPoints(range, shown);
  const step = windowed ? stepFor(shown) : (range.days[0]?.intervalMinutes ?? 60);
  const offCutoff = range.days[0]?.offCutoff ?? 0.5;
  const doses = placeDoses(range, now);
  const checkIns = placeCheckIns(range);
  const hasDyskinesia = points.some((p) => p.dyskinesia !== null);
  const sleep = asleepStretches(points);
  const night = nights(range.dayCount);
  // The band is the range of the windows in each step: none over days, or for single windows.
  const showBand = windowed && !multiDay && step >= 1;
  // Tremor is the theme's violet; the chance of OFF a blue, dyskinesia pink, the doses amber.
  const tremorColor = theme.tremor;
  const offColor = theme.palette[4] ?? theme.ink;
  const nameAt = (minute: number) =>
    dayName(addDays(range.firstDay, dayIndexAt(minute, range.dayCount)));

  // The days in view, for the summary.
  const inView = [...range.days]
    .filter((d) => {
      const base = dayStart(range, d.day);
      return base + TIMELINE_END > shown.start && base + TIMELINE_START < shown.end;
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  const viewDays = new Set(inView.map((d) => d.day));
  const first = inView[0];
  const last = inView[inView.length - 1];
  const names =
    !first || !last
      ? 'no day'
      : first === last
        ? dayName(first.day)
        : `${dayName(first.day)} to ${dayName(last.day)}`;
  const recordedHours = inView.reduce(
    (sum, d) => sum + (d.symptoms.length * d.intervalMinutes) / 60,
    0,
  );
  const offTotal = inView.reduce((sum, d) => sum + offHours(d), 0);
  const viewDoses = doses.filter((d) => viewDays.has(d.day));
  const taken = viewDoses.filter((d) => d.state === 'taken' || d.state === 'late').length;
  const due = viewDoses.filter((d) => d.state !== 'upcoming').length;
  const label =
    recordedHours === 0
      ? `Symptom timeline, ${names}: no watch data.`
      : `Symptom timeline, ${names}: over the OFF line for ${formatHours(offTotal)} ` +
        `of ${formatHours(recordedHours)} recorded. ${taken} of ${due} doses due so far taken.`;

  // Each day's name and OFF hours, above the part of it in view (if enough of it is).
  const dayLabels = new Map<number, string>();
  for (let index = 0; index < range.dayCount; index++) {
    const waking = dayView(index);
    const from = Math.max(shown.start, waking.start);
    const to = Math.min(shown.end, waking.end);
    if (to - from < span * 0.06) continue;
    const day = addDays(range.firstDay, index);
    const loaded = range.days.find((d) => d.day === day);
    const hours = loaded ? offHours(loaded) : null;
    const stat =
      !loaded || hours === null
        ? ''
        : loaded.symptoms.length === 0
          ? 'No watch data'
          : loaded.complete
            ? `OFF ${formatHours(hours)}`
            : `${formatHours(hours)} OFF so far`;
    const text = `{name|${dayName(day)}}${stat ? `${multiDay ? '\n' : '   '}{stat|${stat}}` : ''}`;
    dayLabels.set((from + to) / 2, text);
  }

  const axisText = { color: theme.inkMuted, fontFamily: theme.fontFamily, fontSize: 12 };
  const markLineBase = { silent: true, symbol: ['none', 'none'], animation: false };
  const noLabel = { show: false };

  // Full-height dose lines only once a day or less is in view: over days, the lane is enough.
  const doseLineColor: Record<DoseState, string> = {
    taken: theme.dose,
    late: theme.dose,
    skipped: theme.missed,
    missed: theme.missed,
    upcoming: theme.dose,
  };
  const doseLines = multiDay
    ? []
    : doses
        .filter((d) => d.state === 'taken' || d.state === 'late')
        .map((placed) => ({
          xAxis: placed.minute,
          lineStyle: {
            color: doseLineColor[placed.state],
            type: placed.state === 'late' ? ('dotted' as const) : ('solid' as const),
            width: 1.5,
            opacity: 0.6,
          },
          label: noLabel,
        }));
  const nowLine =
    range.days.some((d) => !d.complete) && range.days.length
      ? [
          {
            xAxis: axisMinute(range, now, range.days[0]?.timezone ?? 'UTC'),
            lineStyle: { color: theme.ink, type: 'solid' as const, width: 1 },
            label: { formatter: 'Now', position: 'end' as const, color: theme.ink, fontSize: 11 },
          },
        ]
      : [];
  const midnights = Array.from({ length: Math.max(0, range.dayCount - 1) }, (_, i) => ({
    xAxis: (i + 1) * DAY_MINUTES,
    lineStyle: { color: theme.axisLine, type: 'solid' as const, width: 1 },
    label: noLabel,
  }));
  const shade = (alpha: number) => ({ color: withAlpha(theme.inkMuted, alpha) });
  const area = (
    [from, to]: [number, number],
    alpha: number,
  ): [{ xAxis: number; itemStyle: { color: string } }, { xAxis: number }] => [
    { xAxis: from, itemStyle: shade(alpha) },
    { xAxis: to },
  ];
  const nightAreas = night.map((stretch) => area(stretch, 0.1));
  const sleepAreas = sleep.map((stretch) => area(stretch, 0.14));

  const doseSize = multiDay ? 11 : 15;
  // Doses taken close together (within a 40th of the view) would print over each other: the
  // first of them says all their times ("7 am late, 8 am"), and the others sit just after it.
  const together = new Map<PlacedDose, { label: string | null; offset: number }>();
  let cluster: PlacedDose[] = [];
  const closeCluster = () => {
    cluster.forEach((placed, i) =>
      together.set(placed, {
        label: i === 0 ? cluster.map((d) => d.label).join(', ') : null,
        offset: i * (doseSize + 3),
      }),
    );
    cluster = [];
  };
  for (const placed of [...doses].sort((a, b) => a.minute - b.minute)) {
    const previous = cluster[cluster.length - 1];
    if (previous && placed.minute - previous.minute > span / 40) closeCluster();
    cluster.push(placed);
  }
  closeCluster();
  const doseItem = (placed: PlacedDose) => {
    const { label: shared, offset } = together.get(placed) ?? { label: placed.label, offset: 0 };
    const style =
      placed.state === 'taken'
        ? { symbol: PILL, itemStyle: { color: theme.dose } }
        : placed.state === 'late'
          ? {
              symbol: PILL,
              itemStyle: { color: theme.surface, borderColor: theme.dose, borderWidth: 2 },
            }
          : placed.state === 'missed'
            ? {
                symbol: PILL,
                itemStyle: { color: theme.surface, borderColor: theme.missed, borderWidth: 2 },
              }
            : placed.state === 'upcoming'
              ? {
                  symbol: PILL,
                  itemStyle: {
                    color: theme.surface,
                    borderColor: theme.dose,
                    borderWidth: 1.5,
                    borderType: 'dashed' as const,
                  },
                }
              : {
                  symbol: CROSS,
                  itemStyle: { color: 'transparent', borderColor: theme.missed, borderWidth: 2 },
                };
    return {
      value: [placed.minute, LANES[1]],
      ...style,
      symbolSize: placed.state === 'skipped' ? doseSize * 0.7 : doseSize,
      symbolOffset: [offset, 0],
      label:
        multiDay || shared === null
          ? noLabel
          : {
              show: true,
              position: 'right' as const,
              formatter: shared,
              color: theme.ink,
              fontFamily: theme.fontFamily,
              fontSize: 11,
            },
    };
  };

  const checkInColor: Record<
    CheckInAnswer,
    { color: string; borderColor: string; borderWidth: number }
  > = {
    off: { color: offColor, borderColor: offColor, borderWidth: 0 },
    dyskinesia: { color: theme.dyskinesia, borderColor: theme.dyskinesia, borderWidth: 0 },
    fine: { color: theme.inkMuted, borderColor: theme.inkMuted, borderWidth: 0 },
    asleep: { color: withAlpha(theme.inkMuted, 0.3), borderColor: theme.inkMuted, borderWidth: 1 },
    unanswered: { color: theme.surface, borderColor: theme.inkMuted, borderWidth: 1.5 },
  };

  /** What's near a minute, for the tooltip: within half a step, or 3 minutes. */
  const near = (minute: number, at: number) => Math.abs(at - minute) <= Math.max(3, step / 2);

  const checkInText = (placed: PlacedCheckIn, point: ZoomPoint | undefined) => {
    const c = placed.checkIn;
    const when = escapeHtml(clockTime(placed.minute, false));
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
      { top: 50, left: 76, right: 12, height: 40 },
      { top: 288, left: 76, right: 12, height: 64 },
      { top: 112, left: 76, right: 12, height: 140 },
    ],
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', axis: 'x', lineStyle: { color: theme.axisLine } },
      backgroundColor: theme.surface,
      borderColor: theme.gridLine,
      textStyle: { color: theme.ink, fontFamily: theme.fontFamily, fontSize: 12 },
      formatter: (params) => {
        const firstParam = Array.isArray(params) ? params[0] : params;
        const minute = Number((firstParam as { axisValue?: number } | undefined)?.axisValue ?? NaN);
        const point = nearestPoint(points, minute);
        const at = point ? point.minute - point.width / 2 : minute;
        const time = escapeHtml(
          (range.dayCount > 1 ? `${nameAt(at)}, ` : '') + clockTime(at, windowed && step < 1),
        );
        const doseText = doses
          .filter((d) => near(minute, d.minute))
          .map((d) => `<br/><strong>Dose</strong> ${escapeHtml(describeDose(d))}`)
          .join('');
        const placed = checkIns.find((c) => near(minute, c.minute));
        const extra = doseText + (placed ? checkInText(placed, point) : '');
        if (!point) return `<strong>${time}</strong><br/>Watch not worn${extra}`;
        const spread =
          point.windows > 1 && point.tremorLow !== null && point.tremorHigh !== null
            ? ` (${point.tremorLow.toFixed(1)} to ${point.tremorHigh.toFixed(1)} over ${point.windows} windows)`
            : '';
        const asleep =
          point.asleep !== null && point.asleep >= ASLEEP_FROM
            ? `<br/>Asleep <strong>${pct(point.asleep)}</strong>`
            : '';
        return (
          `<strong>${time}</strong>` +
          (point.tremor === null
            ? ''
            : `<br/>Tremor <strong>${point.tremor.toFixed(1)}</strong> of 2 (0 none, 1 slight, 2 severe)${spread}`) +
          `<br/>Chance of being OFF <strong>${pct(point.off)}</strong>` +
          (point.dyskinesia === null
            ? ''
            : `<br/>Chance of dyskinesia <strong>${pct(point.dyskinesia)}</strong>`) +
          asleep +
          extra
        );
      },
    },
    // Scroll or pinch to zoom, drag to pan; the view comes back in, as the zoom event, to regroup.
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: [0, 1, 2],
        filterMode: 'none',
        startValue: shown.start,
        endValue: shown.end,
        minValueSpan: MIN_VIEW_MINUTES,
      },
    ],
    xAxis: [0, 1, 2].map((gridIndex) => ({
      type: 'value' as const,
      gridIndex,
      min: bounds.start,
      max: bounds.end,
      interval: axisInterval(shown),
      // The lanes' axis carries the day names, above the chart.
      position: gridIndex === 0 ? ('top' as const) : ('bottom' as const),
      axisLine: { show: gridIndex !== 0, lineStyle: { color: theme.axisLine } },
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel:
        gridIndex === 0
          ? {
              show: true,
              interval: 0,
              margin: 10,
              customValues: [...dayLabels.keys()],
              formatter: (minute: number) => dayLabels.get(minute) ?? '',
              rich: {
                name: { color: theme.ink, fontWeight: 'bold', fontSize: 12.5, lineHeight: 16 },
                stat: { color: theme.inkMuted, fontSize: 12, lineHeight: 16 },
              },
              fontFamily: theme.fontFamily,
            }
          : {
              ...axisText,
              show: gridIndex === 1,
              hideOverlap: true,
              customValues: axisTimes(shown),
              formatter: (minute: number) =>
                timeOfDay(minute) === 0
                  ? (nameAt(minute).split(' ')[0] ?? '')
                  : formatTimeOfDay(timeOfDay(minute)),
            },
    })),
    yAxis: [
      {
        type: 'category',
        gridIndex: 0,
        data: [...LANES],
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { ...axisText, fontSize: 11 },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 1,
        interval: 0.5,
        name:
          '{off|━━} {title|Chance of being OFF}' +
          (hasDyskinesia ? '      {dys|━━} {title|Chance of dyskinesia}' : ''),
        nameLocation: 'end',
        nameGap: 8,
        nameTextStyle: {
          ...axisText,
          align: 'left',
          rich: {
            title: { color: theme.ink, fontWeight: 'bold', fontSize: 12 },
            off: { color: offColor, fontWeight: 'bold', fontSize: 12 },
            dys: { color: theme.dyskinesia, fontWeight: 'bold', fontSize: 12 },
          },
        },
        axisLabel: { ...axisText, formatter: (value: number) => formatPercent(value) },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
      {
        type: 'value',
        gridIndex: 2,
        min: 0,
        max: 2,
        interval: 1,
        name: 'Tremor',
        nameLocation: 'end',
        nameGap: 8,
        nameTextStyle: { ...axisText, align: 'left', fontWeight: 'bold', color: theme.ink },
        axisLabel: {
          ...axisText,
          formatter: (value: number) => TREMOR_LABELS[value] ?? '',
        },
        splitLine: { lineStyle: { color: theme.gridLine } },
      },
    ],
    series: [
      {
        name: 'Doses',
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: doses.map(doseItem),
        labelLayout: { hideOverlap: true },
        z: 5,
        markArea: { silent: true, data: nightAreas },
      },
      {
        name: 'Check-ins',
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: checkIns.map((c) => ({
          value: [c.minute, LANES[0]],
          itemStyle: checkInColor[c.answer],
        })),
        symbol: 'circle',
        symbolSize: multiDay ? 8 : 10,
        z: 5,
      },
      // The tremor's range: an invisible line at the low end, and the band stacked on it.
      ...(showBand
        ? [
            {
              name: 'band-low',
              type: 'line' as const,
              xAxisIndex: 2,
              yAxisIndex: 2,
              data: line(points, (p) => p.tremorLow),
              stack: 'range',
              symbol: 'none',
              lineStyle: { opacity: 0 },
              silent: true,
              tooltip: { show: false },
            },
            {
              name: 'Tremor range',
              type: 'line' as const,
              xAxisIndex: 2,
              yAxisIndex: 2,
              data: line(points, (p) =>
                p.tremorHigh === null || p.tremorLow === null ? null : p.tremorHigh - p.tremorLow,
              ),
              stack: 'range',
              symbol: 'none',
              lineStyle: { opacity: 0 },
              areaStyle: { color: withAlpha(theme.tremor, 0.2) },
              silent: true,
            },
          ]
        : []),
      {
        name: 'OFF likelihood',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: line(points, (p) => p.off),
        symbol: 'none',
        lineStyle: { color: offColor, width: multiDay ? 1.5 : 2, cap: 'round', join: 'round' },
        itemStyle: { color: offColor },
        markLine: {
          ...markLineBase,
          data: [
            {
              yAxis: offCutoff,
              lineStyle: { color: theme.inkMuted, type: 'dashed', width: 1 },
              // Labelled at its right end, small, so it doesn't cover the lines.
              label: {
                formatter: 'OFF line',
                position: 'insideEndTop' as const,
                color: theme.inkMuted,
                fontSize: 10,
              },
            },
            ...midnights,
            ...nowLine.map((l) => ({ ...l, label: noLabel })),
          ],
        },
        // The nights and sleep, shaded behind the lines.
        markArea: { silent: true, data: [...nightAreas, ...sleepAreas] },
      },
      ...(hasDyskinesia
        ? [
            {
              name: 'Dyskinesia likelihood',
              type: 'line' as const,
              xAxisIndex: 1,
              yAxisIndex: 1,
              data: line(points, (p) => p.dyskinesia),
              symbol: 'none',
              lineStyle: { color: theme.dyskinesia, width: multiDay ? 1.5 : 2 },
              itemStyle: { color: theme.dyskinesia },
            },
          ]
        : []),
      {
        name: 'Tremor estimate',
        type: 'line',
        xAxisIndex: 2,
        yAxisIndex: 2,
        data: line(points, (p) => p.tremor),
        symbol: 'none',
        lineStyle: { color: tremorColor, width: 2.2, cap: 'round', join: 'round' },
        itemStyle: { color: tremorColor },
        areaStyle: { color: withAlpha(tremorColor, showBand ? 0.05 : 0.12) },
        markLine: {
          ...markLineBase,
          data: [...midnights, ...doseLines, ...nowLine],
        },
        markArea: { silent: true, data: [...nightAreas, ...sleepAreas] },
      },
      ...(multiDay
        ? []
        : [
            {
              name: 'Check-in tremor',
              type: 'scatter' as const,
              xAxisIndex: 2,
              yAxisIndex: 2,
              data: checkIns.filter((c) => c.tremor !== null).map((c) => [c.minute, c.tremor]),
              symbol: 'diamond',
              symbolSize: 10,
              itemStyle: { color: theme.surface, borderColor: theme.ink, borderWidth: 2 },
              z: 5,
            },
          ]),
    ],
  };

  // The keys name only what's in view.
  const visible = (minute: number) => minute >= shown.start && minute <= shown.end;
  // The panels name their own lines (in their titles) and the OFF line is labelled on the chart:
  // the key is only for the marks that need one.
  const legend: LegendItem[] = [
    ...(sleep.length ? [{ label: 'Asleep', color: theme.inkMuted, mark: 'band' as const }] : []),
    ...(!multiDay && checkIns.some((c) => c.tremor !== null && visible(c.minute))
      ? [{ label: 'Tremor they reported', color: theme.ink, mark: 'ring' as const }]
      : []),
  ];

  const has = (state: DoseState) => doses.some((d) => d.state === state && visible(d.minute));
  const doseLegend: LegendItem[] = [
    { label: 'Taken', color: theme.dose, mark: 'pill' },
    ...(has('late')
      ? [
          {
            label: `Over ${LATE_AFTER_MINUTES} min late`,
            color: theme.dose,
            mark: 'pillRing' as const,
          },
        ]
      : []),
    ...(has('skipped') ? [{ label: 'Skipped', color: theme.missed, mark: 'cross' as const }] : []),
    ...(has('missed') ? [{ label: 'Missed', color: theme.missed, mark: 'pillRing' as const }] : []),
    ...(has('upcoming')
      ? [{ label: 'To come', color: theme.dose, mark: 'pillRing' as const }]
      : []),
  ];
  const answered = (answer: CheckInAnswer) =>
    checkIns.some((c) => c.answer === answer && visible(c.minute));
  const checkInLegend: LegendItem[] = [
    { label: 'OFF', color: offColor, mark: 'dot' },
    { label: 'Dyskinesia', color: theme.dyskinesia, mark: 'dot' },
    { label: 'Fine (ON)', color: theme.inkMuted, mark: 'dot' },
    ...(answered('asleep')
      ? [{ label: 'Asleep', color: withAlpha(theme.inkMuted, 0.5), mark: 'dot' as const }]
      : []),
    ...(answered('unanswered')
      ? [{ label: 'Not answered', color: theme.inkMuted, mark: 'ring' as const }]
      : []),
  ];

  return { option, label, legend, doseLegend, checkInLegend };
}

export interface TimelineHour {
  /** The day, "YYYY-MM-DD". */
  day: string;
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

/** The days in view hour by hour (all of them by default), oldest first, for the table view. */
export function timelineHours(data: TimelineData, now: Date, view?: TimelineView): TimelineHour[] {
  const range = asRange(data);
  const shown = view ?? wholeRange(range.dayCount);
  const doses = placeDoses(range, now);
  const checkIns = placeCheckIns(range);
  const hours: TimelineHour[] = [];
  const days = [...range.days].sort((a, b) => a.day.localeCompare(b.day));
  for (const day of days) {
    const base = dayStart(range, day.day);
    if (base + TIMELINE_END <= shown.start || base + TIMELINE_START >= shown.end) continue;
    const intervals = day.symptoms.map((s) => ({
      interval: s,
      minute: axisMinute(range, s.start, day.timezone),
    }));
    for (let start = base + TIMELINE_START; start < base + TIMELINE_END; start += 60) {
      const inHour: SymptomInterval[] = intervals
        .filter(({ minute }) => minute >= start && minute < start + 60)
        .map(({ interval }) => interval);
      const tremors = inHour.flatMap((s) => (s.tremor === null ? [] : [s.tremor]));
      const dyskinesia = inHour.flatMap((s) => (s.dyskinesia === null ? [] : [s.dyskinesia]));
      const off = average(inHour.map((s) => s.off));
      const tremor = average(tremors);
      hours.push({
        day: day.day,
        hour: formatTimeOfDay(start - base),
        off: off === null ? null : Math.round(off * 100) / 100,
        tremor: tremor === null ? null : Math.round(tremor * 10) / 10,
        dyskinesia: dyskinesia.length ? Math.max(...dyskinesia) : null,
        doses: doses
          .filter((d) => d.day === day.day && d.minute >= start && d.minute < start + 60)
          .map(describeDose),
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
  }
  return hours;
}
