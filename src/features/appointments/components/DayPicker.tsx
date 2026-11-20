import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  addDays,
  addMonths,
  formatDayLong,
  formatMonth,
  isWeekend,
  monthOf,
  weekdayOf,
} from '../model/clinicTime';

interface DayPickerProps {
  /** The chosen day, "YYYY-MM-DD" on the clinic's calendar. */
  value: string;
  onChange: (day: string) => void;
  /** The clinic's today: nothing before it can be chosen. */
  today: string;
  /** Days the patient said they'd like, marked with a dot. */
  preferredDays?: ReadonlySet<string>;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A month on the clinic's calendar. Weekends and past days can't be chosen. */
export function DayPicker({ value, onChange, today, preferredDays }: DayPickerProps) {
  const headingId = useId();
  const [month, setMonth] = useState(() => monthOf(value || today));
  // Follow the chosen day when it moves to another month (a preferred time was chosen).
  const [shownFor, setShownFor] = useState(value);
  if (value !== shownFor) {
    setShownFor(value);
    if (value && monthOf(value) !== month) setMonth(monthOf(value));
  }

  const lead = (weekdayOf(month) + 6) % 7;
  const days: string[] = [];
  for (let d = month; monthOf(d) === month; d = addDays(d, 1)) days.push(d);
  const canGoBack = month > monthOf(today);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Earlier month"
          disabled={!canGoBack}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <p id={headingId} className="text-sm font-medium" aria-live="polite">
          {formatMonth(month)}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Later month"
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <ChevronRightIcon aria-hidden="true" />
        </Button>
      </div>
      <div
        role="group"
        aria-labelledby={headingId}
        className="grid grid-cols-7 gap-0.5 text-center"
      >
        {WEEKDAYS.map((w) => (
          <span key={w} aria-hidden="true" className="py-0.5 text-[0.7rem] text-muted-foreground">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const closed = isWeekend(day);
          const past = day < today;
          const chosen = day === value;
          const preferred = preferredDays?.has(day) ?? false;
          return (
            <button
              key={day}
              type="button"
              disabled={closed || past}
              aria-pressed={chosen}
              aria-label={`${formatDayLong(day)}${preferred ? ', they would like this day' : ''}${
                closed ? ', clinic closed' : ''
              }`}
              onClick={() => onChange(day)}
              className={cn(
                'relative flex h-8 items-center justify-center rounded-md text-xs tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                chosen
                  ? 'bg-primary font-semibold text-primary-foreground'
                  : 'hover:bg-primary/10 disabled:hover:bg-transparent',
                (closed || past) && 'cursor-not-allowed text-muted-foreground/50',
                day === today && !chosen && 'ring-1 ring-primary/40',
              )}
            >
              {Number(day.slice(8))}
              {preferred && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute bottom-0.5 size-1 rounded-full',
                    chosen ? 'bg-primary-foreground' : 'bg-warning',
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
