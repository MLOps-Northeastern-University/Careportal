import { RadioIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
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
import { useMonitoringDay } from '../api/queries';
import {
  isWholeDay,
  MIN_VIEW_MINUTES,
  stepFor,
  stepName,
  TIMELINE_END,
  TIMELINE_START,
  timelineChart,
  timelineHours,
  viewAround,
  WHOLE_DAY,
  zoomView,
  type TimelineView,
} from '../charts/timeline';
import { browserTimeZone, minutesIntoDay, recentDays } from '../model/days';
import type { MonitoringSummary } from '../model/monitoring';
import { ChartPanel, PanelState } from './ChartPanel';

interface SymptomTimelineProps {
  patientId: string;
  summary: Pick<MonitoringSummary, 'firstDay' | 'lastDay' | 'timezone'>;
  now: Date;
}

/** After a scroll or pinch stops for this long, the line is regrouped for the new view. */
const ZOOM_SETTLE_MS = 150;

/** The views the presets jump to, in minutes; the whole day is its own. */
const PRESETS = [
  { span: 60, label: '1 h' },
  { span: 180, label: '3 h' },
] as const;

/**
 * One day of watch estimates, doses and check-ins, with the last few days to pick from.
 * Zooming in (scroll or pinch on the chart) shows the model's 10-second windows in finer
 * steps, down to each window. Live mode has the watch send a minute at a time.
 */
export function SymptomTimeline({ patientId, summary, now }: SymptomTimelineProps) {
  const { firstDay, lastDay, timezone } = summary;
  const days = useMemo(
    () => (firstDay && lastDay ? recentDays({ firstDay, lastDay }, now, timezone) : []),
    [firstDay, lastDay, now, timezone],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? days[0]?.day ?? null;
  const dayLabel = days.find((option) => option.day === day)?.label ?? '';
  const isToday = day !== null && day === days[0]?.day;

  const carePlan = useCarePlan(patientId);
  const setLive = useSetLiveMode(patientId);
  const live = carePlan.data?.live ?? false;

  const { data, error, isPending, isPlaceholderData, refetch } = useMonitoringDay(
    patientId,
    day,
    live && isToday,
  );

  // The part of the day in view, kept with the day it's for: another day starts whole.
  const [zoom, setZoom] = useState<{ day: string | null; view: TimelineView }>({
    day: null,
    view: WHOLE_DAY,
  });
  const view = zoom.day === day ? zoom.view : WHOLE_DAY;
  const setView = useCallback((next: TimelineView) => setZoom({ day, view: next }), [day]);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(settle.current ?? undefined), []);
  const onZoom = useCallback(
    (start: number, end: number) => {
      clearTimeout(settle.current ?? undefined);
      settle.current = setTimeout(() => {
        const span = TIMELINE_END - TIMELINE_START;
        setView({
          start: TIMELINE_START + (start / 100) * span,
          end: TIMELINE_START + (end / 100) * span,
        });
      }, ZOOM_SETTLE_MS);
    },
    [setView],
  );
  const span = view.end - view.start;
  // Where a preset centres: now on today, else the middle of the view.
  const nowMinute = minutesIntoDay(now, timezone);
  const presetCenter =
    isToday && isWholeDay(view) && nowMinute > TIMELINE_START
      ? nowMinute
      : (view.start + view.end) / 2;
  const preset = isWholeDay(view)
    ? 'day'
    : (PRESETS.find((p) => Math.abs(p.span - span) < 1)?.label ?? '');
  const onDoubleClick = useCallback(
    (minute: number) => setView(viewAround(minute, Math.max(MIN_VIEW_MINUTES, span / 3))),
    [setView, span],
  );

  const theme = useChartTheme();
  const chart = useMemo(
    () => (data ? timelineChart(data, dayLabel, now, theme, view) : null),
    [data, dayLabel, now, theme, view],
  );
  const hours = useMemo(() => (data ? timelineHours(data, now) : []), [data, now]);

  const inOtherZone = browserTimeZone() !== timezone;
  const hasWindows = Boolean(data?.windows);

  return (
    <ChartPanel
      title="Symptom timeline"
      description={
        <>
          Watch estimates through the day, with doses and check-ins.
          {hasWindows &&
            ` Zoom with the buttons, the slider, a double click, or scroll and pinch, down to single 10-second windows; showing each ${stepName(stepFor(view))}.`}
          {live &&
            ' Live: the watch sends a minute at a time, and the chart updates every 15 seconds.'}
          {inOtherZone && ` Times are the patient's own (${timezone}).`}
        </>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Zoom" className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Zoom out"
              disabled={isWholeDay(view)}
              onClick={() => setView(zoomView(view, 2))}
            >
              <ZoomOutIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Zoom in"
              disabled={span <= MIN_VIEW_MINUTES + 0.01}
              onClick={() => setView(zoomView(view, 0.5))}
            >
              <ZoomInIcon />
            </Button>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Time shown"
              value={preset}
              onValueChange={(value) => {
                if (value === 'day') setView(WHOLE_DAY);
                const chosen = PRESETS.find((p) => p.label === value);
                if (chosen) setView(viewAround(presetCenter, chosen.span));
              }}
            >
              {PRESETS.map((p) => (
                <ToggleGroupItem key={p.label} value={p.label}>
                  {p.label}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value="day">Day</ToggleGroupItem>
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
                if (on) setPicked(null);
              }}
            >
              <RadioIcon className={cn(live && 'text-primary')} />
              Live
            </Toggle>
          )}
          {days.length > 1 && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Day to show"
              value={day ?? ''}
              // Clicking the shown day again would clear the choice. Ignore that.
              onValueChange={(value) => value && setPicked(value)}
            >
              {days.map((option) => (
                <ToggleGroupItem key={option.day} value={option.day}>
                  {option.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>
      }
    >
      {setLive.isError && (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t change Live mode. Try again.
        </p>
      )}
      {chart && data ? (
        <>
          <ChartLegend items={chart.legend} />
          {/* While another day loads, the last one stays, faded, so the page doesn't jump. */}
          <div className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}>
            <Chart
              option={chart.option}
              label={chart.label}
              className="h-[21.5rem]"
              onZoom={onZoom}
              onDoubleClick={onDoubleClick}
            />
          </div>
          <ChartTable
            caption={`Symptoms by hour, ${dayLabel}`}
            columns={[
              'Hour',
              'OFF likelihood (average)',
              'Tremor estimate, 0 to 2 (average)',
              'Dyskinesia likelihood (highest)',
              'Doses',
              'Check-ins',
            ]}
            rows={hours.map((hour) => [
              hour.hour,
              hour.off === null ? 'Watch not worn' : formatPercent(hour.off),
              hour.tremor === null ? '' : hour.tremor.toFixed(1),
              hour.dyskinesia === null ? '' : formatPercent(hour.dyskinesia),
              hour.doses.join('; '),
              hour.checkIns.join('; '),
            ])}
          />
        </>
      ) : (
        <PanelState
          isPending={isPending}
          error={error}
          onRetry={() => void refetch()}
          what="symptom timeline"
          heightClass="h-80"
        />
      )}
    </ChartPanel>
  );
}
