import { CalendarClockIcon, MapPinIcon, VideoIcon } from 'lucide-react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatClock, formatDateTime } from '@/lib/format';
import { useCancelAppointment, useMoveAppointment } from '../api/queries';
import { KIND_LABELS, type Appointment } from '../model/appointments';
import { BookingDialog } from './BookingDialog';

interface AppointmentItemProps {
  appointment: Appointment;
  now: Date;
  /** On the Appointments tab, whose it is; on their own page it goes without saying. */
  showPatient?: boolean;
}

/** One appointment: when, how and where, and Move or Cancel while it's still to come. */
export function AppointmentItem({
  appointment: a,
  now,
  showPatient = false,
}: AppointmentItemProps) {
  const cancelled = a.status === 'cancelled';
  const where = a.kind === 'video' ? 'Video call' : (a.location ?? 'The clinic');
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card p-3">
      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          <span className="tabular-nums">
            {formatClock(a.start)}–{formatClock(a.end)}
          </span>
          {!showPatient && <span className="sr-only">, {formatDateTime(a.start, now)}</span>}
          {showPatient && (
            <>
              {' · '}
              <Link
                to={`/patients/${a.patientId}`}
                className="underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {a.patientName}
              </Link>
            </>
          )}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            {a.kind === 'video' ? (
              <VideoIcon aria-hidden="true" className="size-3.5" />
            ) : (
              <MapPinIcon aria-hidden="true" className="size-3.5" />
            )}
            {where}
          </span>
          {a.withWhom && <span>With {a.withWhom}</span>}
          {a.requestId && <span>They asked for it</span>}
        </p>
        {a.kind === 'video' && a.videoUrl && (
          <p className="truncate text-sm text-muted-foreground">{a.videoUrl}</p>
        )}
      </div>
      {cancelled ? (
        <Badge variant="outline">Cancelled</Badge>
      ) : (
        <div className="flex flex-wrap gap-2">
          <MoveButton appointment={a} now={now} />
          <CancelButton appointment={a} now={now} />
        </div>
      )}
    </li>
  );
}

function MoveButton({ appointment: a, now }: { appointment: Appointment; now: Date }) {
  const move = useMoveAppointment(a.patientId, a.id);
  return (
    <BookingDialog
      trigger={
        <Button size="sm" variant="outline">
          <CalendarClockIcon aria-hidden="true" data-icon="inline-start" />
          Move
        </Button>
      }
      title={`Move ${a.patientName}'s appointment`}
      description={`Now ${formatDateTime(a.start, now)}, ${KIND_LABELS[a.kind].toLowerCase()}. The app shows the new time and reminds them again.`}
      submitLabel="Move appointment"
      appointment={a}
      patient={{ id: a.patientId, name: a.patientName }}
      save={(_patientId, booking) => move.mutateAsync(booking)}
    />
  );
}

function CancelButton({ appointment: a, now }: { appointment: Appointment; now: Date }) {
  const cancel = useCancelAppointment(a.patientId, a.id);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="ghost">
          Cancel
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel this appointment?</AlertDialogTitle>
          <AlertDialogDescription>
            {a.patientName}, {formatDateTime(a.start, now)}. The CareLoop app shows it as cancelled
            and stops its reminders. This can&apos;t be undone; book a new one if needed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {cancel.isError && <ErrorState title="Couldn't cancel it" error={cancel.error} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction
            disabled={cancel.isPending}
            onClick={(event) => {
              // Stay open until it's done, so a failure shows here.
              event.preventDefault();
              cancel.mutate();
            }}
          >
            {cancel.isPending ? 'Cancelling…' : 'Cancel appointment'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
