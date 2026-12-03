import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from '@/components/ui/native-select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { showErrorsAndFocus } from '@/lib/forms';
import { useReplacePrescription } from '../api/queries';
import { formatDoseTime } from '../model/doseTimes';
import type { Medicine } from '../model/medicine';
import {
  findMedicine,
  MEDICINE_GROUPS,
  PARKINSONS_MEDICINES,
  TIMES_PER_DAY,
} from '../model/parkinsonsMedicines';
import {
  checkPrescription,
  draftName,
  draftsFromPrescription,
  emptyMedicineDraft,
  nextDoseTime,
  OTHER,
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
          const firstInput = (event.currentTarget as HTMLElement).querySelector<HTMLElement>(
            'select, input',
          );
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
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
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

        {replace.isError && <ErrorState title="Couldn't save medicines" error={replace.error} />}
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

const QUICK_TIMES: { perDay: 1 | 2 | 3 | 4; label: string }[] = [
  { perDay: 1, label: 'Once' },
  { perDay: 2, label: 'Twice' },
  { perDay: 3, label: '3 times' },
  { perDay: 4, label: '4 times' },
];

function MedicineFields({ draft, number, errors, onChange, onRemove }: MedicineFieldsProps) {
  const id = `medicine-${draft.key}`;
  const label = draftName(draft) || `medicine ${number}`;
  const listed = draft.medicine === OTHER ? undefined : findMedicine(draft.medicine);

  const chooseMedicine = (value: string) => {
    const next = value === OTHER ? undefined : findMedicine(value);
    onChange({
      medicine: value,
      // A strength of the medicine before stays only if this one has it too.
      strength:
        next && next.strengths.includes(draft.strength)
          ? draft.strength
          : next?.strengths.length === 1
            ? (next.strengths[0] ?? '')
            : value === OTHER
              ? OTHER
              : '',
      // Its usual times, if none are set yet.
      times: draft.times.length === 0 && next ? [...TIMES_PER_DAY[next.perDay]] : draft.times,
    });
  };

  const setTime = (index: number, value: string) =>
    onChange({ times: draft.times.map((t, i) => (i === index ? value : t)) });
  const removeTime = (index: number) =>
    onChange({ times: draft.times.filter((_, i) => i !== index) });

  return (
    <FieldSet className="rounded-lg border p-4" aria-label={`Medicine ${number}`}>
      <div className="flex items-center justify-between gap-2">
        <FieldLegend variant="label">Medicine {number}</FieldLegend>
        <Button type="button" variant="ghost" size="icon-sm" onClick={onRemove}>
          <Trash2Icon aria-hidden="true" />
          <span className="sr-only">Remove {label}</span>
        </Button>
      </div>
      <FieldGroup className="gap-4">
        <Field data-invalid={Boolean(errors.name)}>
          <FieldLabel htmlFor={`${id}-name`}>Medicine</FieldLabel>
          <NativeSelect
            id={`${id}-name`}
            className="w-full"
            value={draft.medicine}
            aria-invalid={Boolean(errors.name) && draft.medicine !== OTHER}
            onChange={(event) => chooseMedicine(event.target.value)}
          >
            <NativeSelectOption value="" disabled>
              Choose a medicine
            </NativeSelectOption>
            {MEDICINE_GROUPS.map((group) => (
              <NativeSelectOptGroup key={group} label={group}>
                {PARKINSONS_MEDICINES.filter((m) => m.group === group).map((m) => (
                  <NativeSelectOption key={m.name} value={m.name}>
                    {m.label}
                  </NativeSelectOption>
                ))}
              </NativeSelectOptGroup>
            ))}
            <NativeSelectOption value={OTHER}>Other (type the name)</NativeSelectOption>
          </NativeSelect>
          {draft.medicine === OTHER && (
            <>
              <Input
                id={`${id}-other-name`}
                aria-label="Medicine name"
                value={draft.otherName}
                autoComplete="off"
                maxLength={PRESCRIPTION_LIMITS.nameLength}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={`${id}-other-hint`}
                onChange={(event) => onChange({ otherName: event.target.value })}
              />
              <FieldDescription id={`${id}-other-hint`}>
                Reminders work for any medicine, but the model only counts the listed ones.
              </FieldDescription>
            </>
          )}
          <FieldError>{errors.name}</FieldError>
        </Field>

        <Field data-invalid={Boolean(errors.dose)}>
          <FieldLabel htmlFor={`${id}-dose`}>Strength</FieldLabel>
          {listed ? (
            <NativeSelect
              id={`${id}-dose`}
              className="w-full"
              value={draft.strength}
              aria-invalid={Boolean(errors.dose) && draft.strength !== OTHER}
              onChange={(event) =>
                onChange({
                  strength: event.target.value,
                  otherDose: event.target.value === OTHER ? draft.otherDose : '',
                })
              }
            >
              <NativeSelectOption value="" disabled>
                Choose a strength
              </NativeSelectOption>
              {listed.strengths.map((s) => (
                <NativeSelectOption key={s} value={s}>
                  {s}
                </NativeSelectOption>
              ))}
              <NativeSelectOption value={OTHER}>Other (type the dose)</NativeSelectOption>
            </NativeSelect>
          ) : null}
          {(!listed || draft.strength === OTHER) && (
            <Input
              id={listed ? `${id}-other-dose` : `${id}-dose`}
              aria-label={listed ? 'Dose' : undefined}
              value={draft.otherDose}
              placeholder="For example 100/25 mg"
              autoComplete="off"
              disabled={draft.medicine === ''}
              maxLength={PRESCRIPTION_LIMITS.doseLength}
              aria-invalid={Boolean(errors.dose)}
              onChange={(event) => onChange({ strength: OTHER, otherDose: event.target.value })}
            />
          )}
          <FieldError>{errors.dose}</FieldError>
        </Field>

        <FieldSet data-invalid={Boolean(errors.times)}>
          <FieldLegend variant="label">Times</FieldLegend>
          <ul className="flex flex-wrap gap-2" aria-label="Times of day">
            {draft.times.map((time, index) => (
              <li key={index} className="flex items-center gap-0.5 rounded-lg border px-1 py-0.5">
                <Input
                  type="time"
                  step={300}
                  className="h-7 w-[6.5rem] border-0 px-1 shadow-none"
                  aria-label={`Dose time ${index + 1}`}
                  aria-invalid={Boolean(errors.times) && time === ''}
                  value={time}
                  onChange={(event) => setTime(index, event.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => removeTime(index)}
                >
                  <XIcon aria-hidden="true" />
                  <span className="sr-only">
                    Remove {time ? formatDoseTime(time) : `time ${index + 1}`}
                  </span>
                </Button>
              </li>
            ))}
            <li>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-invalid={Boolean(errors.times) && draft.times.length === 0}
                disabled={draft.times.length >= PRESCRIPTION_LIMITS.timesPerMedicine}
                onClick={() => onChange({ times: [...draft.times, nextDoseTime(draft.times)] })}
              >
                <PlusIcon aria-hidden="true" data-icon="inline-start" />
                Add time
              </Button>
            </li>
          </ul>
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="text-muted-foreground" id={`${id}-quick`}>
              A day:
            </span>
            <div role="group" aria-labelledby={`${id}-quick`} className="flex flex-wrap gap-1.5">
              {QUICK_TIMES.map((q) => (
                <Button
                  key={q.perDay}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChange({ times: [...TIMES_PER_DAY[q.perDay]] })}
                >
                  {q.label}
                </Button>
              ))}
            </div>
          </div>
          <FieldError>{errors.times}</FieldError>
        </FieldSet>
      </FieldGroup>
    </FieldSet>
  );
}
