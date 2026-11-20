import { useId, useMemo } from 'react';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/format';
import { useSchedule, useWaitingRequests } from '../api/queries';
import { groupByDay, startOfDay } from '../model/appointments';
import { AppointmentItem } from './AppointmentItem';
import { RequestCard } from './RequestCard';

/** How far ahead the schedule looks. */
export const SCHEDULE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The Appointments tab: who's waiting for a booking, then what's booked, day by day. */
export function AppointmentsBoard({ now }: { now: Date }) {
  return (
    <div className="space-y-8">
      <WaitingRequests now={now} />
      <Schedule now={now} />
    </div>
  );
}

function WaitingRequests({ now }: { now: Date }) {
  const headingId = useId();
  const { data: requests, error, isPending, refetch } = useWaitingRequests();
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Waiting for a booking
        </h2>
        <p className="text-sm text-muted-foreground">
          Patients who asked from the CareLoop app, urgent first. Call backs are in the Inbox.
        </p>
      </div>
      {isPending && <Skeleton className="h-28 w-full" />}
      {!isPending && !requests && (
        <ErrorState title="Couldn't load requests" error={error} onRetry={() => void refetch()} />
      )}
      {requests?.length === 0 && (
        <EmptyState title="Nobody is waiting" description="New requests from patients show here." />
      )}
      {requests && requests.length > 0 && (
        <ol aria-label="Requests waiting for a booking" className="space-y-3">
          {requests.map((r) => (
            <RequestCard key={r.id} request={r} now={now} showPatient />
          ))}
        </ol>
      )}
    </section>
  );
}

function dayLabel(day: Date, now: Date): string {
  const today = startOfDay(now).getTime();
  if (day.getTime() === today) return 'Today';
  if (day.getTime() === today + DAY_MS) return 'Tomorrow';
  const weekday = day.toLocaleDateString(undefined, { weekday: 'long' });
  return `${weekday}, ${formatDate(day, now)}`;
}

function Schedule({ now }: { now: Date }) {
  const headingId = useId();
  // From the start of today, so this morning's appointments still show. Fixed per day.
  const dayStart = startOfDay(now).getTime();
  const range = useMemo(
    () => ({ start: new Date(dayStart), end: new Date(dayStart + SCHEDULE_DAYS * DAY_MS) }),
    [dayStart],
  );
  const { data: appointments, error, isPending, refetch } = useSchedule(range);
  const days = appointments ? groupByDay(appointments) : [];
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="space-y-1">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Booked
        </h2>
        <p className="text-sm text-muted-foreground">The next {SCHEDULE_DAYS} days, from today.</p>
      </div>
      {isPending && <Skeleton className="h-28 w-full" />}
      {!isPending && !appointments && (
        <ErrorState
          title="Couldn't load the schedule"
          error={error}
          onRetry={() => void refetch()}
        />
      )}
      {appointments?.length === 0 && (
        <EmptyState
          title="Nothing booked"
          description={`No appointments in the next ${SCHEDULE_DAYS} days.`}
        />
      )}
      {days.map(({ day, appointments: onDay }) => {
        const label = dayLabel(day, now);
        return (
          <div key={day.getTime()} className="space-y-2">
            <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
            <ol aria-label={`Appointments ${label}`} className="space-y-2">
              {onDay.map((a) => (
                <AppointmentItem key={a.id} appointment={a} now={now} showPatient />
              ))}
            </ol>
          </div>
        );
      })}
    </section>
  );
}
