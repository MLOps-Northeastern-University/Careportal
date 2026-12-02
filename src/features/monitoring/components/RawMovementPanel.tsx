import { useEffect, useMemo, useState } from 'react';
import { Chart } from '@/components/charts/Chart';
import { useChartTheme } from '@/components/charts/theme';
import { EmptyState } from '@/components/states/EmptyState';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatClock, formatTimeAgo } from '@/lib/format';
import { RAW_MINUTES } from '../api/monitoringApi';
import { RAW_REFRESH_MS, useRawMovement } from '../api/queries';
import { axisColors, rawMovementChart } from '../charts/rawMovement';
import { AXES, chunkMetrics, streamTotals, type Axis } from '../model/rawMetrics';
import { ChartPanel, PanelState } from './ChartPanel';

// Chunks are 10 minutes long, so a window shorter than 20 minutes can hold none. Up to an hour shows
// every 40 ms; longer windows show averages, so a week's answer is about the size of an hour's.
const WINDOWS = [
  { minutes: 30, label: 'Last 30 min' },
  { minutes: 60, label: 'Last 60 min' },
  { minutes: 120, label: 'Last 2 hours' },
  { minutes: 24 * 60, label: 'Last 24 hours' },
  { minutes: 7 * 24 * 60, label: 'Last week' },
] as const;

/** A clock that ticks every few seconds, so "received 12 s ago" stays true between refreshes. */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/**
 * The raw accelerometer samples the watch has sent, as they arrive: X, Y and Z in g from the stored chunks,
 * refreshed every few seconds while Live is on. For checking that a watch is streaming and what it sends, not
 * for reading symptoms (the timeline above is the model's view).
 */
export function RawMovementPanel({ patientId }: { patientId: string }) {
  const [minutes, setMinutes] = useState<number>(RAW_MINUTES);
  const [live, setLive] = useState(true);
  const { data, error, isPending, isFetching, refetch } = useRawMovement(patientId, minutes, live);
  const theme = useChartTheme();
  const now = useNow(RAW_REFRESH_MS);
  const [visible, setVisible] = useState<Record<Axis, boolean>>({ x: true, y: true, z: true });
  const [showMetrics, setShowMetrics] = useState(false);
  const chart = useMemo(
    () => (data ? rawMovementChart(data, theme, visible) : null),
    [data, theme, visible],
  );
  const colors = axisColors(theme);
  const newest = data?.chunks.at(-1);

  return (
    <ChartPanel
      title="Raw movement"
      description={
        newest
          ? `Newest chunk received ${formatTimeAgo(newest.receivedAt, now)}. ${resolution(data)}`
          : 'The samples the watch has sent, as they arrive.'
      }
      actions={
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="raw-window">
            Minutes of raw movement to show
          </label>
          <NativeSelect
            id="raw-window"
            size="sm"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          >
            {WINDOWS.map((w) => (
              <option key={w.minutes} value={w.minutes}>
                {w.label}
              </option>
            ))}
          </NativeSelect>
          <Button
            type="button"
            size="sm"
            variant={live ? 'default' : 'outline'}
            aria-pressed={live}
            onClick={() => setLive((on) => !on)}
          >
            {live ? (isFetching ? 'Live, updating…' : 'Live') : 'Paused'}
          </Button>
        </div>
      }
    >
      {chart && data && data.x.length > 0 ? (
        <>
          <div role="group" aria-label="Axes to show" className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">Show</span>
            {AXES.map((axis) => (
              <Button
                key={axis}
                type="button"
                size="xs"
                variant={visible[axis] ? 'secondary' : 'outline'}
                aria-pressed={visible[axis]}
                onClick={() => setVisible((v) => ({ ...v, [axis]: !v[axis] }))}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-0.5 w-3 rounded-full"
                  style={{ background: colors[axis], opacity: visible[axis] ? 1 : 0.3 }}
                />
                {axis.toUpperCase()}
              </Button>
            ))}
          </div>
          {chart.legend.length === 0 ? (
            <p className="flex h-72 items-center justify-center rounded-lg border text-sm text-muted-foreground">
              Every axis is hidden. Turn one on to see the movement.
            </p>
          ) : (
            <Chart option={chart.option} label={chart.label} className="h-72" />
          )}
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={showMetrics}
              aria-controls="raw-stream-metrics"
              onClick={() => setShowMetrics((on) => !on)}
            >
              {showMetrics ? 'Hide what was sent' : 'Show what was sent'}
            </Button>
          </div>
          {showMetrics && <StreamMetrics id="raw-stream-metrics" raw={data} />}
        </>
      ) : data ? (
        <EmptyState
          nothingYet
          title={`No raw movement in the ${(WINDOWS.find((w) => w.minutes === minutes)?.label ?? `last ${minutes} min`).toLowerCase()}`}
          description="Chunks appear here a few seconds after the watch sends them."
        />
      ) : (
        <PanelState
          isPending={isPending}
          error={error}
          onRetry={() => void refetch()}
          what="raw movement"
          heightClass="h-72"
        />
      )}
    </ChartPanel>
  );
}

const g = (value: number | null) => (value === null ? '' : `${value.toFixed(3)} g`);

/** What the phone or watch has sent in this window: the totals, then one row per chunk. */
function StreamMetrics({
  id,
  raw,
}: {
  id: string;
  raw: NonNullable<ReturnType<typeof useRawMovement>['data']>;
}) {
  const totals = streamTotals(raw);
  const rows = chunkMetrics(raw).reverse();
  return (
    <div id={id} className="space-y-2 text-sm">
      <p className="text-muted-foreground">
        {totals.chunks} chunks, {totals.samples.toLocaleString()} samples,{' '}
        {Math.round(totals.minutes)} min recorded, {totals.wornMinutes} min worn
        {totals.averageDelaySeconds === null
          ? '.'
          : `, reaching the server ${Math.round(totals.averageDelaySeconds)} s after each chunk ended on average.`}{' '}
        Movement is how much the wrist moved (the spread of the acceleration), peak the largest
        acceleration; both come from the points shown, so they are close but not exact.
      </p>
      <div className="max-h-80 overflow-auto rounded-lg border">
        <Table>
          <TableCaption className="sr-only">What was sent, chunk by chunk</TableCaption>
          <TableHeader>
            <TableRow>
              {['Chunk', 'Samples', 'Worn', 'Received', 'Upload delay', 'Movement', 'Peak'].map(
                (column) => (
                  <TableHead key={column}>{column}</TableHead>
                ),
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.chunk.clientId}>
                <TableCell className="tabular-nums">
                  {formatClock(m.chunk.start)} to {formatClock(m.chunk.end)}
                </TableCell>
                <TableCell className="tabular-nums">{m.chunk.samples.toLocaleString()}</TableCell>
                <TableCell className="tabular-nums">{m.chunk.wornMinutes} min</TableCell>
                <TableCell className="tabular-nums">{formatClock(m.chunk.receivedAt)}</TableCell>
                <TableCell className="tabular-nums">{Math.round(m.delaySeconds)} s</TableCell>
                <TableCell className="tabular-nums">{g(m.movement)}</TableCell>
                <TableCell className="tabular-nums">{g(m.peak)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** What one point on the chart stands for, in words. */
function resolution(raw: { intervalMs: number } | undefined): string {
  if (!raw) return '';
  if (raw.intervalMs <= 40) return '25 points a second shown; the watch sends 100.';
  const seconds = raw.intervalMs / 1000;
  return `Each point is the average of ${seconds < 60 ? `${seconds.toFixed(1)} s` : `${(seconds / 60).toFixed(1)} min`}; choose an hour or less to see every movement.`;
}
