import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { shortName } from '../model/booking';
import type { Availability } from '../model/appointments';
import { formatClockIn, formatDay } from '../model/clinicTime';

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
  /** Times the patient said they'd like, marked "Asked". */
  preferred?: readonly Date[];
  invalid?: boolean;
  describedBy?: string;
}

const SAME_MINUTE_MS = 60_000;

/**
 * The day's times as buttons: free ones to choose, taken ones greyed with whose they are,
 * so the day reads at a glance. Past times today are greyed too.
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
}: SlotGridProps) {
  if (isPending) return <Skeleton className="h-28 w-full" />;
  if (!availability) {
    return <ErrorState title="Couldn't load the day's times" error={error} onRetry={onRetry} />;
  }
  if (!availability.open) {
    return <p className="text-sm text-muted-foreground">The clinic books weekdays only.</p>;
  }
  const anyFree = availability.slots.some((s) => s.free);
  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label={`Times on ${formatDay(day)}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        className="grid grid-cols-3 gap-2 focus-visible:outline-none sm:grid-cols-4"
      >
        {availability.slots.map((slot) => {
          const start = slot.start.toISOString();
          const chosen = value === start;
          const asked = preferred.some(
            (t) => Math.abs(t.getTime() - slot.start.getTime()) < SAME_MINUTE_MS,
          );
          const clock = formatClockIn(slot.start, zone);
          const whose = slot.patientName ? shortName(slot.patientName) : null;
          const label = slot.free
            ? `${clock}${asked ? ', they asked for this time' : ''}`
            : `${clock}, ${whose ? `taken by ${slot.patientName}` : 'past'}`;
          return (
            <button
              key={start}
              type="button"
              role="radio"
              aria-checked={chosen}
              aria-label={label}
              disabled={!slot.free}
              onClick={() => onChange(start)}
              className={cn(
                'flex min-h-12 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-sm tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                slot.free && !chosen && 'bg-card hover:border-primary hover:bg-primary/5',
                chosen && 'border-primary bg-primary font-semibold text-primary-foreground',
                !slot.free && 'cursor-not-allowed border-dashed bg-muted/40 text-muted-foreground',
                asked && !chosen && slot.free && 'border-warning ring-1 ring-warning/40',
              )}
            >
              <span>{clock}</span>
              {whose && <span className="truncate text-[0.7rem] leading-tight">{whose}</span>}
              {asked && slot.free && (
                <span className={cn('text-[0.7rem] leading-tight', !chosen && 'text-warning')}>
                  Asked
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!anyFree && (
        <p className="text-sm text-muted-foreground">
          No free times this day. Choose another day, or type another time.
        </p>
      )}
    </div>
  );
}
