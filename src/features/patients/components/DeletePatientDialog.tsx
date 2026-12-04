import { Trash2Icon } from 'lucide-react';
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
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useDeletePatient } from '../api/queries';
import { namesMatch } from '../model/archive';
import type { PatientDetail } from '../model/patient';

/**
 * Delete an archived patient for good, for doctors. The doctor types the patient's full
 * name first, so it can't happen by a slip. Can't be undone.
 */
export function DeletePatientDialog({
  patient,
}: {
  patient: Pick<PatientDetail, 'id' | 'fullName'>;
}) {
  const inputId = useId();
  const hintId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const remove = useDeletePatient(patient.id);
  const matches = namesMatch(typed, patient.fullName);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setTyped('');
          remove.reset();
        }
      }}
    >
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="destructive">
          <Trash2Icon aria-hidden="true" data-icon="inline-start" />
          Delete permanently
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {patient.fullName} permanently?</AlertDialogTitle>
          <AlertDialogDescription>
            This erases all their data: watch data, check-ins, visits, notes, medicines, messages
            and appointments. It can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor={inputId}>Type their full name to confirm</FieldLabel>
          <Input
            id={inputId}
            autoComplete="off"
            spellCheck={false}
            value={typed}
            aria-describedby={hintId}
            onChange={(event) => setTyped(event.target.value)}
          />
          <FieldDescription id={hintId}>{patient.fullName}</FieldDescription>
        </Field>
        {remove.isError && <ErrorState title="Couldn't delete" error={remove.error} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {/* A plain button, not the dialog's action: it stays open until the Backend agrees. */}
          <Button
            variant="destructive"
            disabled={!matches || remove.isPending}
            onClick={() => remove.mutate(typed)}
          >
            {remove.isPending ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
