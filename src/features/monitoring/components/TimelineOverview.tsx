import { useRef } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import { dayView, nights, wholeRange, type TimelineView, type ZoomPoint } from '../charts/timeline';

interface TimelineOverviewProps {
  /** All the days, from zoomPoints over the whole range: their tremor is drawn. */
  points: ZoomPoint[];
  dayCount: number;
  /** Each day's short name, oldest first: "Fri 27", "Today". */
  dayNames: string[];
  view: TimelineView;
  /** Moves the view to centre on a minute of the axis. */
  onMove: (minute: number) => void;
}

/**
 * All the days at a glance under the timeline, with the part in view marked: click or drag on it
 * to move there. The Earlier and Later buttons do the same from the keyboard, so this is hidden
 * from screen readers.
 */
export function TimelineOverview({
  points,
  dayCount,
  dayNames,
  view,
  onMove,
}: TimelineOverviewProps) {
  const theme = useChartTheme();
  const strip = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const bounds = wholeRange(dayCount);
  const span = bounds.end - bounds.start;
  const x = (minute: number) => ((minute - bounds.start) / span) * 100;
  const y = (tremor: number) => 8 + (1 - tremor / 2) * 84;

  // The tremor line, broken where the watch was off or the model gave no tremor.
  let path = '';
  let previous: ZoomPoint | null = null;
  for (const point of points) {
    if (point.tremor === null) {
      previous = null;
      continue;
    }
    const gap = previous && point.minute - previous.minute > (point.width + previous.width) * 0.75;
    path += `${!previous || gap ? 'M' : 'L'}${x(point.minute).toFixed(2)},${y(point.tremor).toFixed(1)}`;
    previous = point;
  }

  const moveTo = (clientX: number) => {
    const rect = strip.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const fraction = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onMove(bounds.start + fraction * span);
  };

  const left = x(view.start);
  const width = Math.max(0.8, x(view.end) - left);

  return (
    <div aria-hidden="true" className="mt-2 select-none">
      <div
        ref={strip}
        data-testid="timeline-overview"
        className="relative h-10 cursor-pointer touch-none overflow-hidden rounded-md border bg-muted/40"
        onPointerDown={(event) => {
          dragging.current = true;
          event.currentTarget.setPointerCapture?.(event.pointerId);
          moveTo(event.clientX);
        }}
        onPointerMove={(event) => dragging.current && moveTo(event.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <svg
          className="absolute inset-0 size-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {nights(dayCount).map(([from, to]) => (
            <rect
              key={from}
              x={x(from)}
              width={x(to) - x(from)}
              y={0}
              height={100}
              fill={theme.inkMuted}
              opacity={0.12}
            />
          ))}
          <path
            d={path}
            fill="none"
            stroke={theme.tremor}
            strokeWidth={1.25}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div
          className="absolute inset-y-0 rounded-sm border-2 border-primary bg-primary/15"
          style={{ left: `${left}%`, width: `${width}%` }}
        />
      </div>
      <div className="relative mt-1 h-4 text-xs text-muted-foreground">
        {dayNames.map((name, index) => {
          const waking = dayView(index);
          return (
            <span
              key={index}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${x((waking.start + waking.end) / 2)}%` }}
            >
              {name}
            </span>
          );
        })}
      </div>
    </div>
  );
}
