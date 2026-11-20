import { useId } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { usePatientAppointments, usePatientRequests } from '../api/queries';
import { isBookable, isUpcoming } from '../model/appointments';
import { AppointmentItem } from './AppointmentItem';
import { NewAppointmentButton } from './NewAppointmentButton';
import { RequestCard } from './RequestCard';

interface PatientAppointmentsSectionProps {
  patientId: string;
  patientName: string;
  now: Date;
  /** False once monitoring has ended: nothing can be booked then. */
  canBook: boolean;
}

/** On a patient's page: what they asked for and what's booked, with the same actions as the tab. */
export function PatientAppointmentsSection({
  patientId,
  patientName,
  now,
  canBook,
}: PatientAppointmentsSectionProps) {
  const headingId = useId();
  const requests = usePatientRequests(patientId);
  const appointments = usePatientAppointments(patientId);
  const waiting = (requests.data ?? []).filter((r) => isBookable(r) && r.status === 'open');
  const ahead = (appointments.data ?? []).filter((a) => isUpcoming(a, now));
  const failed = requests.error ?? appointments.error;

  return (
    <section id="appointments" aria-labelledby={headingId} className="scroll-mt-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            Appointments
          </h2>
          <p className="text-sm text-muted-foreground">
            What they asked for in the CareLoop app, and what&apos;s booked.
          </p>
        </div>
        {canBook && (
          <NewAppointmentButton now={now} patient={{ id: patientId, name: patientName }} />
        )}
      </div>

      {(requests.isPending || appointments.isPending) && <Skeleton className="h-20 w-full" />}
      {failed && !requests.isPending && !appointments.isPending && (
        <ErrorState
          title="Couldn't load appointments"
          error={failed}
          onRetry={() => {
            void requests.refetch();
            void appointments.refetch();
          }}
        />
      )}
      {waiting.length > 0 && (
        <ol aria-label="Waiting for a booking" className="space-y-3">
          {waiting.map((r) => (
            <RequestCard key={r.id} request={r} now={now} />
          ))}
        </ol>
      )}
      {appointments.data &&
        (ahead.length > 0 ? (
          <ol aria-label="Upcoming appointments" className="space-y-2">
            {ahead.map((a) => (
              <AppointmentItem key={a.id} appointment={a} now={now} />
            ))}
          </ol>
        ) : (
          <p className="text-muted-foreground">Nothing booked.</p>
        ))}
    </section>
  );
}
