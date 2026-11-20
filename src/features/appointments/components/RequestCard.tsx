import { CalendarPlusIcon, XIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTime, formatTimeAgo } from '@/lib/format';
import { useAnswerRequest } from '../api/queries';
import { NOTE_MAX_LENGTH, REQUEST_LABELS, type AppointmentRequest } from '../model/appointments';
import { firstName } from '../model/booking';
import { BookingDialog } from './BookingDialog';

interface RequestCardProps {
  request: AppointmentRequest;
  now: Date;
  /** On the Appointments tab, who asked; on their own page it goes without saying. */
  showPatient?: boolean;
}

/** One patient asking for an appointment: why, when they'd like it, and Schedule or Close. */
export function RequestCard({ request, now, showPatient = false }: RequestCardProps) {
  const urgent = request.type === 'urgent_appointment';
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        {showPatient && (
          <Link
            to={`/patients/${request.patientId}`}
            className="font-medium underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {request.patientName}
          </Link>
        )}
        <Badge variant={urgent ? 'destructive' : 'secondary'}>{REQUEST_LABELS[request.type]}</Badge>
        <span className="text-xs text-muted-foreground">
          Asked {formatTimeAgo(request.createdAt, now)}
        </span>
      </div>
      <p className="whitespace-pre-wrap">{request.reason}</p>
      {request.preferredTimes.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Would like: {request.preferredTimes.map((t) => formatDateTime(t, now)).join(' · ')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <ScheduleButton request={request} />
        <CloseButton request={request} />
      </div>
    </li>
  );
}

function ScheduleButton({ request }: { request: AppointmentRequest }) {
  const answer = useAnswerRequest(request.patientId, request.id);
  return (
    <BookingDialog
      trigger={
        <Button size="sm">
          <CalendarPlusIcon aria-hidden="true" data-icon="inline-start" />
          Schedule
        </Button>
      }
      title={`Book ${request.patientName}`}
      description="They see it on the Care tab of the CareLoop app, with reminders the day before and two hours before."
      submitLabel={`Book it for ${firstName(request.patientName)}`}
      withNote
      patient={{ id: request.patientId, name: request.patientName }}
      preferred={request.preferredTimes}
      save={(_patientId, booking, note) =>
        answer.mutateAsync({ status: 'scheduled', booking, note })
      }
    />
  );
}

function CloseButton({ request }: { request: AppointmentRequest }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <XIcon aria-hidden="true" data-icon="inline-start" />
          Close
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Close without booking</DialogTitle>
          <DialogDescription>
            For a request that&apos;s been handled another way. {request.patientName} sees your note
            in the CareLoop app.
          </DialogDescription>
        </DialogHeader>
        {open && <CloseForm request={request} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function CloseForm({ request, onDone }: { request: AppointmentRequest; onDone: () => void }) {
  const id = useId();
  const [note, setNote] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const answer = useAnswerRequest(request.patientId, request.id);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = note.trim();
    if (!text) {
      setProblem('Tell them why, so they know what happens next.');
      return;
    }
    if (text.length > NOTE_MAX_LENGTH) {
      setProblem(`At most ${NOTE_MAX_LENGTH} characters.`);
      return;
    }
    setProblem(null);
    answer.mutate({ status: 'closed', note: text }, { onSuccess: onDone });
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <Field data-invalid={Boolean(problem)}>
        <FieldLabel htmlFor={`${id}-note`}>Note to the patient</FieldLabel>
        <Textarea
          id={`${id}-note`}
          rows={3}
          value={note}
          aria-invalid={Boolean(problem)}
          placeholder="We'll see you at your visit on Monday instead."
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldDescription>
          {note.length} of {NOTE_MAX_LENGTH} characters
        </FieldDescription>
        <FieldError>{problem}</FieldError>
      </Field>
      {answer.isError && <ErrorState title="That didn't go through" error={answer.error} />}
      <DialogFooter>
        <Button type="submit" variant="outline" disabled={answer.isPending}>
          {answer.isPending ? 'Closing…' : 'Close request'}
        </Button>
      </DialogFooter>
    </form>
  );
}
