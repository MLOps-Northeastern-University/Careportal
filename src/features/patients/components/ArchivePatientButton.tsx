import { ArchiveIcon } from 'lucide-react';
import { useId, useState } from 'react';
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
import { useArchivePatient } from '../api/queries';
import type { PatientDetail } from '../model/patient';

/**
 * Archive a patient: out of the patient list and the notifications, every record kept,
 * and any clinician can restore them. Not while monitoring is active.
 */
export function ArchivePatientButton({ patient }: { patient: PatientDetail }) {
  const hintId = useId();
  const [open, setOpen] = useState(false);
  const archive = useArchivePatient(patient.id);

  if (patient.status === 'active') {
    return (
      <>
        <Button variant="outline" disabled title="End monitoring first" aria-describedby={hintId}>
          <ArchiveIcon aria-hidden="true" data-icon="inline-start" />
          Archive patient
        </Button>
        <span id={hintId} className="sr-only">
          End monitoring first
        </span>
      </>
    );
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) archive.reset();
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline">
          <ArchiveIcon aria-hidden="true" data-icon="inline-start" />
          Archive patient
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Archive {patient.fullName}?</AlertDialogTitle>
          <AlertDialogDescription>
            They leave the patient list, the notifications, the inbox and the appointment queue.
            Their records are kept, and anyone on the care team can restore them.
            {patient.status === 'pending' && ' Their enrollment code stops working.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {archive.isError && <ErrorState title="Couldn't archive" error={archive.error} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* A plain button, not the dialog's action: it stays open until the Backend agrees. */}
          <Button
            disabled={archive.isPending}
            onClick={() => archive.mutate(undefined, { onSuccess: () => setOpen(false) })}
          >
            {archive.isPending ? 'Archiving…' : 'Archive'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
