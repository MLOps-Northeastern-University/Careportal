import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { Availability, Slot } from '../model/appointments';
import { clockIn, formatClockIn, formatDay } from '../model/clinicTime';

interface SlotGridProps {
  day: string;
  availability: Availability | undefined;
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  /** The chosen slot's start (ISO). */
  value: string | null;
  onChange: (start: string) => void;
  zone: string;
  /** Times the patient said they'd like, marked with a dot. */
  preferred?: readonly Date[];
  invalid?: boolean;
  describedBy?: string;
  /** Go to the next open day, when this one has nothing left. */
  onNextDay: () => void;
}

const SAME_MINUTE_MS = 60_000;

/** "9:00" from "9:00 am": the group says which half of the day. */
const shortClock = (date: Date, zone: string) => formatClockIn(date, zone).replace(/ [ap]m$/, '');

/**
 * The day's times as small pills under Morning and Afternoon: free ones to choose, taken
 * and past ones dimmed (whose appointment it is in the tooltip and to screen readers).
 * One radiogroup, so it reads and keys as one choice.
 */
export function SlotGrid({
  day,
  availability,
  isPending,
  error,
  onRetry,
  value,
  onChange,
  zone,
  preferred = [],
  invalid,
  describedBy,
  onNextDay,
}: SlotGridProps) {
  if (isPending) return <Skeleton className="h-24 w-full" />;
  if (!availability) {
    return <ErrorState title="Couldn't load the day's times" error={error} onRetry={onRetry} />;
  }
  if (!availability.open) {
    return <p className="text-sm text-muted-foreground">The clinic books weekdays only.</p>;
  }
  // Past times today aren't shown at all: struck through, they'd read as booked.
  const shown = availability.slots.filter((s) => s.free || s.appointmentId !== null);
  const morning = shown.filter((s) => clockIn(s.start, zone) < '12:00');
  const afternoon = shown.filter((s) => clockIn(s.start, zone) >= '12:00');
  const nothingLeft = !shown.some((s) => s.free);

  const pill = (slot: Slot) => {
    const start = slot.start.toISOString();
    const chosen = value === start;
    const asked = preferred.some(
      (t) => Math.abs(t.getTime() - slot.start.getTime()) < SAME_MINUTE_MS,
    );
    const clock = formatClockIn(slot.start, zone);
    const label = slot.free
      ? `${clock}${asked ? ', they asked for this time' : ''}`
      : `${clock}, taken by ${slot.patientName ?? 'another patient'}`;
    return (
      <button
        key={start}
        type="button"
        role="radio"
        aria-checked={chosen}
        aria-label={label}
        title={slot.free ? undefined : `Taken: ${slot.patientName ?? 'another patient'}`}
        disabled={!slot.free}
        onClick={() => onChange(start)}
        className={cn(
          'relative h-8 rounded-full border text-sm tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
          slot.free && !chosen && 'bg-card hover:border-primary hover:bg-primary/5',
          chosen && 'border-primary bg-primary font-semibold text-primary-foreground',
          !slot.free &&
            'cursor-not-allowed border-transparent bg-muted/60 text-muted-foreground/60 line-through decoration-muted-foreground/40',
        )}
      >
        {shortClock(slot.start, zone)}
        {asked && slot.free && (
          <span
            aria-hidden="true"
            className={cn(
              'absolute top-0.5 right-1.5 size-1.5 rounded-full',
              chosen ? 'bg-primary-foreground' : 'bg-warning',
            )}
          />
        )}
      </button>
    );
  };

  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label={`Times on ${formatDay(day)}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        className="space-y-2 focus-visible:outline-none"
      >
        {(
          [
            ['Morning', morning],
            ['Afternoon', afternoon],
          ] as const
        ).map(
          ([label, group]) =>
            group.length > 0 && (
              <div key={label} className="space-y-1">
                <p aria-hidden="true" className="text-xs text-muted-foreground">
                  {label}
                </p>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-6">{group.map(pill)}</div>
              </div>
            ),
        )}
      </div>
      {nothingLeft && (
        <p className="text-sm text-muted-foreground">
          No times left on {formatDay(day)}.{' '}
          <button
            type="button"
            className="font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onClick={onNextDay}
          >
            Next open day
          </button>
        </p>
      )}
    </div>
  );
}
