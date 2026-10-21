import { useState } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { userFacingMessage } from '@/lib/errors';
import { useEndMonitoring } from '../api/queries';
import { SectionCard } from './SectionCard';

const REASON_MAX_LENGTH = 500;

interface EndMonitoringSectionProps {
  patientId: string;
  patientName: string;
  onEnded: () => void;
}

/** Stop monitoring before its time, with a reason for the record. Can't be undone. */
export function EndMonitoringSection({
  patientId,
  patientName,
  onEnded,
}: EndMonitoringSectionProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const end = useEndMonitoring(patientId);

  const confirm = () => {
    if (!reason.trim()) {
      setProblem('Say why, for the record.');
      return;
    }
    if (reason.length > REASON_MAX_LENGTH) {
      setProblem(`Use at most ${REASON_MAX_LENGTH} characters.`);
      return;
    }
    end.mutate(reason, {
      onSuccess: () => {
        setOpen(false);
        onEnded();
      },
    });
  };

  return (
    <SectionCard
      title="End monitoring"
      tone="danger"
      description="The app stops collecting data and sending reminders. Data so far stays on record. This can't be undone."
    >
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setProblem(null);
        }}
      >
        <AlertDialogTrigger asChild>
          <Button variant="destructive">End monitoring early</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End monitoring for {patientName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their app stops collecting data and sending reminders. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field data-invalid={Boolean(problem)}>
            <FieldLabel htmlFor="end-reason">Reason</FieldLabel>
            <Textarea
              id="end-reason"
              rows={3}
              value={reason}
              aria-invalid={Boolean(problem)}
              aria-describedby="end-reason-hint"
              onChange={(event) => setReason(event.target.value)}
            />
            <FieldDescription id="end-reason-hint">
              Kept with the patient&apos;s record. The audit log notes who ended it, and when.
            </FieldDescription>
            <FieldError>{problem}</FieldError>
          </Field>
          {end.isError && (
            <ErrorState title="Couldn't end monitoring" message={userFacingMessage(end.error)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep monitoring</AlertDialogCancel>
            {/* A plain button, not the dialog's action: it stays open until the Backend agrees. */}
            <Button variant="destructive" disabled={end.isPending} onClick={confirm}>
              {end.isPending ? 'Ending…' : 'End monitoring'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SectionCard>
  );
}
