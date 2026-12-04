import {
  ChevronLeftIcon,
  ChevronRightIcon,
  RadioIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { useChartTheme } from '@/components/charts/theme';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useCarePlan, useSetLiveMode } from '@/features/patients';
import { formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMonitoringDays } from '../api/queries';
import {
  DAY_MINUTES,
  dayIndexAt,
  dayView,
  MIN_VIEW_MINUTES,
  panView,
  sameView,
  stepFor,
  stepName,
  TIMELINE_END,
  TIMELINE_START,
  timelineChart,
  timelineHours,
  viewAround,
  wholeRange,
  zoomPoints,
  zoomView,
  type TimelineRange,
  type TimelineView,
} from '../charts/timeline';
import {
  browserTimeZone,
  dayIn,
  daysBetween,
  formatWeekday,
  minutesIntoDay,
  nameDay,
  recentDays,
} from '../model/days';
import type { MonitoringSummary } from '../model/monitoring';
import { ChartPanel, PanelState } from './ChartPanel';
import { TimelineOverview } from './TimelineOverview';

interface SymptomTimelineProps {
  patientId: string;
  summary: Pick<MonitoringSummary, 'firstDay' | 'lastDay' | 'timezone'>;
  now: Date;
  /** Open on 3 hours around this moment (a check-in's) when it changes; null leaves the view. */
  focusAt?: Date | null;
}

/** How many days the timeline covers, up to the latest. */
export const TIMELINE_DAYS = 7;

/** After a scroll or pinch stops for this long, the line is regrouped for the new view. */
const ZOOM_SETTLE_MS = 150;

const THREE_HOURS = 180;
const WAKING = TIMELINE_END - TIMELINE_START;

type Preset = '3 h' | 'Day' | '3 days' | 'All';

/** Which preset a view is, if any: 3 hours anywhere, or whole days from 6 am. */
function presetOf(view: TimelineView, bounds: TimelineView): Preset | null {
  const span = view.end - view.start;
  const fromMorning = Math.abs((view.start - TIMELINE_START) % DAY_MINUTES) < 1;
  if (sameView(view, bounds)) return 'All';
  if (Math.abs(span - THREE_HOURS) < 1) return '3 h';
  if (fromMorning && Math.abs(span - WAKING) < 1) return 'Day';
  if (fromMorning && Math.abs(span - (2 * DAY_MINUTES + WAKING)) < 1) return '3 days';
  return null;
}

/**
 * The last week of watch estimates, doses and check-ins on one time axis, opening on today.
 * Zooming in (buttons, double click, scroll or pinch) shows the model's 10-second windows in finer
 * steps, down to each window; the strip underneath is the whole week. Live mode has the watch
 * send a minute at a time.
 */
export function SymptomTimeline({ patientId, summary, now, focusAt = null }: SymptomTimelineProps) {
  const { firstDay, lastDay, timezone } = summary;
  // Oldest first, ending on the latest day with data.
  const dayKeys = useMemo(
    () =>
      firstDay && lastDay
        ? recentDays({ firstDay, lastDay }, now, timezone, TIMELINE_DAYS)
            .map((option) => option.day)
            .reverse()
        : [],
    [firstDay, lastDay, now, timezone],
  );
  const dayCount = dayKeys.length;
  const firstKey = dayKeys[0] ?? null;
  const today = dayIn(now, timezone);

  const carePlan = useCarePlan(patientId);
  const setLive = useSetLiveMode(patientId);
  const live = carePlan.data?.live ?? false;

  const { days, isPending, error, refetch } = useMonitoringDays(
    patientId,
    dayKeys,
    live && dayKeys.includes(today) ? today : null,
  );
  const range = useMemo<TimelineRange | null>(
    () => (firstKey ? { firstDay: firstKey, dayCount, days } : null),
    [firstKey, dayCount, days],
  );
  const bounds = useMemo(() => wholeRange(dayCount), [dayCount]);

  // The part of the axis in view, kept with the days it's for: new days start on the latest,
  // or on yesterday before today's 6 am, when today has nothing yet.
  const rangeKey = `${firstKey}/${dayCount}`;
  const [zoom, setZoom] = useState<{ key: string; view: TimelineView } | null>(null);
  const beforeMorning =
    dayCount > 1 && dayKeys.at(-1) === today && minutesIntoDay(now, timezone) < TIMELINE_START;
  const opening = dayView(Math.max(0, dayCount - (beforeMorning ? 2 : 1)));
  const view = zoom?.key === rangeKey ? zoom.view : opening;
  const setView = useCallback(
    (next: TimelineView) => setZoom({ key: rangeKey, view: next }),
    [rangeKey],
  );
  // A check-in opened (from the notifications or the list): 3 hours around it, once per check-in
  // (adjusted while rendering, as React suggests for state that follows a prop).
  const focusMs = focusAt?.getTime() ?? null;
  const [focused, setFocused] = useState<number | null>(null);
  if (focusMs !== null && focusMs !== focused && firstKey) {
    setFocused(focusMs);
    const moment = new Date(focusMs);
    const minute =
      daysBetween(firstKey, dayIn(moment, timezone)) * DAY_MINUTES +
      minutesIntoDay(moment, timezone);
    if (minute >= bounds.start - DAY_MINUTES && minute <= bounds.end + DAY_MINUTES) {
      setZoom({ key: rangeKey, view: viewAround(minute, THREE_HOURS, bounds) });
    }
  }
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(settle.current ?? undefined), []);
  const onZoom = useCallback(
    (start: number, end: number) => {
      clearTimeout(settle.current ?? undefined);
      settle.current = setTimeout(() => {
        const width = bounds.end - bounds.start;
        setView({
          start: bounds.start + (start / 100) * width,
          end: bounds.start + (end / 100) * width,
        });
      }, ZOOM_SETTLE_MS);
    },
    [bounds, setView],
  );

  const span = view.end - view.start;
  const middle = (view.start + view.end) / 2;
  const nowMinute = firstKey
    ? daysBetween(firstKey, today) * DAY_MINUTES + minutesIntoDay(now, timezone)
    : null;
  const nowInView = nowMinute !== null && nowMinute > view.start && nowMinute < view.end;
  // The presets open on now when it's in view, else on the day in the middle.
  // Before today's 6 am, when today has nothing yet, that's the end of yesterday.
  const focus =
    nowInView && nowMinute !== null
      ? beforeMorning
        ? (dayCount - 2) * DAY_MINUTES + TIMELINE_END - 1
        : nowMinute
      : middle;
  const focusDay = dayIndexAt(focus, dayCount);
  const lastOfThree = Math.min(dayCount - 1, Math.max(2, focusDay));
  const presets: { preset: Preset; label: string; view: TimelineView }[] = [
    { preset: '3 h', label: '3 h', view: viewAround(focus, THREE_HOURS, bounds) },
    { preset: 'Day', label: 'Day', view: dayView(focusDay) },
    ...(dayCount > 3
      ? [
          {
            preset: '3 days' as const,
            label: '3 days',
            view: { start: dayView(lastOfThree - 2).start, end: dayView(lastOfThree).end },
          },
        ]
      : []),
    ...(dayCount > 1
      ? [
          {
            preset: 'All' as const,
            label: dayCount === TIMELINE_DAYS ? 'Week' : `${dayCount} days`,
            view: bounds,
          },
        ]
      : []),
  ];
  const active = presetOf(view, bounds);
  // Earlier and later go a day (or three) at a time on those presets, else a view's width.
  const shift = active === 'Day' ? DAY_MINUTES : active === '3 days' ? 3 * DAY_MINUTES : span;
  const onDoubleClick = useCallback(
    (minute: number) => setView(viewAround(minute, Math.max(MIN_VIEW_MINUTES, span / 3), bounds)),
    [setView, span, bounds],
  );

  const theme = useChartTheme();
  const dayName = useCallback((day: string) => nameDay(day, now, timezone), [now, timezone]);
  const chart = useMemo(
    () => (range && range.days.length ? timelineChart(range, now, theme, { view, dayName }) : null),
    [range, now, theme, view, dayName],
  );
  const hours = useMemo(() => (range ? timelineHours(range, now, view) : []), [range, now, view]);
  const overview = useMemo(
    () => (range ? zoomPoints(range, wholeRange(range.dayCount)) : []),
    [range],
  );
  const shortNames = dayKeys.map((day) => {
    const name = dayName(day);
    return name === formatWeekday(day) ? name.split(' ').slice(0, 2).join(' ') : name;
  });

  const tableDays = [...new Set(hours.map((hour) => hour.day))];
  const tableName =
    tableDays.length > 1
      ? `${dayName(tableDays[0] ?? '')} to ${dayName(tableDays.at(-1) ?? '')}`
      : dayName(tableDays[0] ?? today);
  const withDay = tableDays.length > 1;

  const inOtherZone = browserTimeZone() !== timezone;
  const hasWindows = days.some((day) => day.windows !== null);

  return (
    <ChartPanel
      title="Symptom timeline"
      description={
        <>
          The last {dayCount > 1 ? `${dayCount} days` : 'day'} of watch estimates, doses and
          check-ins on one line.
          {hasWindows &&
            ` Zoom with the buttons, a double click, or scroll and pinch, down to single 10-second windows; showing each ${stepName(stepFor(view))}.`}
          {dayCount > 1 &&
            ' The strip under the chart is all the days: drag the box to move, pull its edges or scroll on it to zoom.'}
          {live &&
            ' Live: the watch sends a minute at a time, and the chart updates every 15 seconds.'}
          {inOtherZone && ` Times are the patient's own (${timezone}).`}
        </>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Move" className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Earlier"
              disabled={view.start <= bounds.start + 0.5}
              onClick={() => setView(panView(view, -shift, bounds))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Later"
              disabled={view.end >= bounds.end - 0.5}
              onClick={() => setView(panView(view, shift, bounds))}
            >
              <ChevronRightIcon />
            </Button>
          </div>
          <div role="group" aria-label="Zoom" className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Zoom out"
              disabled={span >= bounds.end - bounds.start - 0.5}
              onClick={() => setView(zoomView(view, 2, bounds))}
            >
              <ZoomOutIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Zoom in"
              disabled={span <= MIN_VIEW_MINUTES + 0.01}
              onClick={() => setView(zoomView(view, 0.5, bounds))}
            >
              <ZoomInIcon />
            </Button>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Time shown"
              value={active ?? ''}
              onValueChange={(value) => {
                const chosen = presets.find((p) => p.preset === value);
                if (chosen) setView(chosen.view);
              }}
            >
              {presets.map((p) => (
                <ToggleGroupItem key={p.preset} value={p.preset}>
                  {p.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {carePlan.data && (
            <Toggle
              variant="outline"
              size="sm"
              aria-label="Live mode"
              pressed={live}
              disabled={setLive.isPending}
              onPressedChange={(on) => {
                setLive.mutate(on);
                // Back to today, where the new minutes land.
                if (on) setZoom(null);
              }}
            >
              <RadioIcon className={cn(live && 'text-primary')} />
              Live
            </Toggle>
          )}
        </div>
      }
    >
      {setLive.isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t change Live mode. Try again.
        </p>
      )}
      {chart && range ? (
        <>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <ChartLegend title="Doses" items={chart.doseLegend} />
            <ChartLegend title="Check-ins" items={chart.checkInLegend} />
            {chart.legend.length > 0 && <ChartLegend items={chart.legend} />}
          </div>
          <Chart
            option={chart.option}
            label={chart.label}
            className="h-[23.5rem]"
            onZoom={onZoom}
            onDoubleClick={onDoubleClick}
          />
          {dayCount > 1 && (
            <TimelineOverview
              points={overview}
              dayCount={dayCount}
              dayNames={shortNames}
              view={view}
              onChange={setView}
            />
          )}
          <ChartTable
            caption={`Symptoms by hour, ${tableName}`}
            columns={[
              ...(withDay ? ['Day'] : []),
              'Hour',
              'Tremor, 0 to 2 (average)',
              'Chance of being OFF (average)',
              'Chance of dyskinesia (highest)',
              'Doses',
              'Check-ins',
            ]}
            rows={hours.map((hour) => [
              ...(withDay ? [dayName(hour.day)] : []),
              hour.hour,
              hour.off === null ? 'Watch not worn' : (hour.tremor?.toFixed(1) ?? ''),
              hour.off === null ? '' : formatPercent(hour.off),
              hour.dyskinesia === null ? '' : formatPercent(hour.dyskinesia),
              hour.doses.join('; '),
              hour.checkIns.join('; '),
            ])}
          />
        </>
      ) : (
        <PanelState
          isPending={isPending || dayCount === 0}
          error={error}
          onRetry={refetch}
          what="symptom timeline"
          heightClass="h-80"
        />
      )}
    </ChartPanel>
  );
}
