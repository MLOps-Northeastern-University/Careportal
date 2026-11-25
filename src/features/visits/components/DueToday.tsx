import { CalendarCheckIcon, CheckIcon, ClipboardPenIcon } from 'lucide-react';
import { useId } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { useDueVisits } from '../api/queries';
import { DUE_STATUS_LABELS, localDay, type DueStatus } from '../model/due';

const STATUS_STYLE: Record<DueStatus, string> = {
  not_started: 'text-muted-foreground',
  in_progress: 'text-primary',
  seen: 'text-muted-foreground',
};

/**
 * The patients booked for today, first thing on clinic day, with how far each
 * visit has got. Nothing when nobody's due. Booked from each visit's next-visit
 * date, so there are no times to sort by: in name order.
 */
export function DueToday({ now, selectedId }: { now: Date; selectedId?: string }) {
  const headingId = useId();
  const { data: due } = useDueVisits(localDay(now));
  if (!due || due.length === 0) return null;

  return (
    <section aria-labelledby={headingId} className="border-b bg-primary-wash/40">
      <h3
        id={headingId}
        className="flex items-center gap-1.5 px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        <CalendarCheckIcon aria-hidden="true" className="size-3.5 text-primary" />
        Due today
        <span className="font-normal tabular-nums">· {due.length}</span>
      </h3>
      <ul className="pb-1.5">
        {due.map((patient) => {
          const selected = patient.patientId === selectedId;
          return (
            <li key={patient.patientId}>
              <Link
                to={`/patients/${patient.patientId}`}
                aria-current={selected ? 'page' : undefined}
                className={cn(
                  'flex items-center justify-between gap-3 px-3 py-2 text-sm transition-colors hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                  selected && 'bg-primary-wash font-medium',
                )}
              >
                <span className="truncate">{patient.fullName}</span>
                <span
                  className={cn(
                    'flex shrink-0 items-center gap-1 text-xs',
                    STATUS_STYLE[patient.status],
                  )}
                >
                  {patient.status === 'in_progress' && (
                    <ClipboardPenIcon aria-hidden="true" className="size-3.5" />
                  )}
                  {patient.status === 'seen' && (
                    <CheckIcon aria-hidden="true" className="size-3.5" />
                  )}
                  {DUE_STATUS_LABELS[patient.status]}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
