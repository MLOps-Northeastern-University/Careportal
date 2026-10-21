import { PlusIcon, Trash2Icon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { userFacingMessage } from '@/lib/errors';
import { useReplacePrescription } from '../api/queries';
import type { Medicine } from '../model/medicine';
import {
  checkPrescription,
  draftsFromPrescription,
  emptyMedicineDraft,
  PRESCRIPTION_LIMITS,
  type MedicineDraft,
  type MedicineDraftErrors,
} from '../model/prescriptionForm';

interface PrescriptionEditorProps {
  patientId: string;
  prescription: readonly Medicine[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

/** A side panel for changing the patient's medicines. Saving replaces the whole list. */
export function PrescriptionEditor({ open, onOpenChange, ...props }: PrescriptionEditorProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-full sm:max-w-lg"
        // Start in the first field rather than on the first button, which removes a medicine.
        onOpenAutoFocus={(event) => {
          const firstInput = (event.currentTarget as HTMLElement).querySelector('input');
          if (firstInput) {
            event.preventDefault();
            firstInput.focus();
          }
        }}
      >
        <SheetHeader>
          <SheetTitle>Edit medicines</SheetTitle>
          <SheetDescription>
            The patient's app reminds them at these times, in their own time zone.
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open, so every opening starts from the saved medicines. */}
        {open && <PrescriptionForm {...props} onCancel={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  );
}

interface PrescriptionFormProps {
  patientId: string;
  prescription: readonly Medicine[];
  onSaved: () => void;
  onCancel: () => void;
}

function PrescriptionForm({ patientId, prescription, onSaved, onCancel }: PrescriptionFormProps) {
  const [drafts, setDrafts] = useState(() => draftsFromPrescription(prescription));
  const [errors, setErrors] = useState<MedicineDraftErrors[]>([]);
  const replace = useReplacePrescription(patientId);

  const update = (key: string, change: Partial<MedicineDraft>) =>
    setDrafts((current) => current.map((d) => (d.key === key ? { ...d, ...change } : d)));
  const remove = (index: number) => {
    setDrafts((current) => current.filter((_, i) => i !== index));
    setErrors((current) => current.filter((_, i) => i !== index));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkPrescription(drafts);
    if (!check.ok) {
      const form = event.currentTarget;
      // Show the errors now, then move to the first one, so keyboard and screen reader users find it.
      flushSync(() => setErrors(check.errors));
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    setErrors([]);
    replace.mutate(check.medicines, { onSuccess: onSaved });
  };

  const atLimit = drafts.length >= PRESCRIPTION_LIMITS.medicines;

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-6 overflow-y-auto px-4">
        {drafts.length === 0 && (
          <p className="text-muted-foreground">
            No medicines. Saving an empty list stops every reminder.
          </p>
        )}

        {drafts.map((draft, index) => (
          <MedicineFields
            key={draft.key}
            draft={draft}
            number={index + 1}
            errors={errors[index] ?? {}}
            onChange={(change) => update(draft.key, change)}
            onRemove={() => remove(index)}
          />
        ))}

        <Button
          type="button"
          variant="outline"
          disabled={atLimit}
          onClick={() => setDrafts((current) => [...current, emptyMedicineDraft()])}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          Add medicine
        </Button>
        {atLimit && (
          <p className="text-sm text-muted-foreground">
            A prescription can have up to {PRESCRIPTION_LIMITS.medicines} medicines.
          </p>
        )}

        {replace.isError && (
          <ErrorState title="Couldn't save medicines" message={userFacingMessage(replace.error)} />
        )}
      </div>

      <SheetFooter className="flex-row justify-end border-t">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={replace.isPending}>
          {replace.isPending ? 'Saving…' : 'Save medicines'}
        </Button>
      </SheetFooter>
    </form>
  );
}

interface MedicineFieldsProps {
  draft: MedicineDraft;
  number: number;
  errors: MedicineDraftErrors;
  onChange: (change: Partial<MedicineDraft>) => void;
  onRemove: () => void;
}

function MedicineFields({ draft, number, errors, onChange, onRemove }: MedicineFieldsProps) {
  const id = `medicine-${draft.key}`;
  const label = draft.name.trim() || `medicine ${number}`;

  return (
    <FieldSet className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <FieldLegend variant="label">Medicine {number}</FieldLegend>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          <span className="sr-only">Remove {label}</span>
        </Button>
      </div>
      <FieldGroup className="gap-4">
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
          <Input
            id={`${id}-name`}
            value={draft.name}
            autoComplete="off"
            maxLength={PRESCRIPTION_LIMITS.nameLength}
            aria-invalid={Boolean(errors.name)}
            onChange={(event) => onChange({ name: event.target.value })}
          />
          <FieldError>{errors.name}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.dose)}>
          <FieldLabel htmlFor={`${id}-dose`}>Dose</FieldLabel>
          <Input
            id={`${id}-dose`}
            value={draft.dose}
            autoComplete="off"
            maxLength={PRESCRIPTION_LIMITS.doseLength}
            aria-invalid={Boolean(errors.dose)}
            onChange={(event) => onChange({ dose: event.target.value })}
          />
          <FieldError>{errors.dose}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.times)}>
          <FieldLabel htmlFor={`${id}-times`}>Times</FieldLabel>
          <Input
            id={`${id}-times`}
            value={draft.times}
            autoComplete="off"
            aria-invalid={Boolean(errors.times)}
            aria-describedby={`${id}-times-hint`}
            onChange={(event) => onChange({ times: event.target.value })}
          />
          <FieldDescription id={`${id}-times-hint`}>
            Separate times with commas, for example 7 am, 11 am, 3 pm.
          </FieldDescription>
          <FieldError>{errors.times}</FieldError>
        </Field>
      </FieldGroup>
    </FieldSet>
  );
}
