import { useEffect, useLayoutEffect, useRef } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import {
  dayView,
  dragView,
  nights,
  viewAround,
  wholeRange,
  zoomAround,
  type DragKind,
  type TimelineView,
  type ZoomPoint,
} from '../charts/timeline';

/** How much a notch of the wheel zooms. */
const WHEEL_ZOOM = 0.0015;

interface TimelineOverviewProps {
  /** All the days, from zoomPoints over the whole range: their tremor is drawn. */
  points: ZoomPoint[];
  dayCount: number;
  /** Each day's short name, oldest first: "Fri 27", "Today". */
  dayNames: string[];
  view: TimelineView;
  /** A new view, chosen on the strip. */
  onChange: (view: TimelineView) => void;
}

/**
 * All the days at a glance under the timeline, with the part in view marked. Drag the box to
 * move it, pull either edge to zoom, click elsewhere to jump there, or scroll over the strip to
 * zoom around the pointer. The buttons above the chart do all of this from the keyboard, so the
 * strip is hidden from screen readers.
 */
export function TimelineOverview({
  points,
  dayCount,
  dayNames,
  view,
  onChange,
}: TimelineOverviewProps) {
  const theme = useChartTheme();
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ kind: DragKind; x: number; from: TimelineView } | null>(null);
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

  /** Minutes of the axis per pixel of the strip, and the minute under a pointer. */
  const scale = () => {
    const rect = strip.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? { rect, perPixel: span / rect.width } : null;
  };
  const minuteAt = (clientX: number) => {
    const s = scale();
    if (!s) return null;
    const fraction = Math.min(1, Math.max(0, (clientX - s.rect.left) / s.rect.width));
    return bounds.start + fraction * span;
  };

  // The wheel zooms here rather than scrolling the page: React's wheel listener can't stop that.
  const latest = useRef({ view, onChange, bounds, minuteAt });
  useLayoutEffect(() => {
    latest.current = { view, onChange, bounds, minuteAt };
  });
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const { view: current, onChange: change, bounds: whole, minuteAt: at } = latest.current;
      const minute = at(event.clientX);
      if (minute === null) return;
      event.preventDefault();
      change(zoomAround(current, minute, Math.exp(event.deltaY * WHEEL_ZOOM), whole));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const left = x(view.start);
  const width = Math.max(0.8, x(view.end) - left);

  return (
    <div aria-hidden="true" className="mt-2 select-none">
      <div
        ref={strip}
        data-testid="timeline-overview"
        className="relative h-10 cursor-pointer touch-none overflow-hidden rounded-md border bg-muted/40"
        onPointerDown={(event) => {
          const handle = (event.target as HTMLElement).dataset.handle as DragKind | undefined;
          const minute = minuteAt(event.clientX);
          if (minute === null) return;
          let from = view;
          let kind: DragKind = handle ?? 'move';
          // Outside the box: jump there first, then drag from there.
          if (!handle && (minute < view.start || minute > view.end)) {
            from = viewAround(minute, view.end - view.start, bounds);
            onChange(from);
            kind = 'move';
          }
          drag.current = { kind, x: event.clientX, from };
          event.currentTarget.setPointerCapture?.(event.pointerId);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          const s = scale();
          if (!current || !s) return;
          onChange(
            dragView(current.kind, current.from, (event.clientX - current.x) * s.perPixel, bounds),
          );
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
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
          data-testid="timeline-overview-view"
          className="absolute inset-y-0 cursor-grab rounded-sm border-2 border-primary bg-primary/15 active:cursor-grabbing"
          style={{ left: `${left}%`, width: `${width}%` }}
        >
          {(['start', 'end'] as const).map((edge) => (
            <div
              key={edge}
              data-handle={edge}
              className={`absolute inset-y-0 w-3 cursor-ew-resize ${edge === 'start' ? '-left-1.5' : '-right-1.5'}`}
            >
              <span className="pointer-events-none absolute inset-y-2 left-1/2 w-1 -translate-x-1/2 rounded-full bg-primary" />
            </div>
          ))}
        </div>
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
