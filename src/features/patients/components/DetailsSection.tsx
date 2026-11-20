import { useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { showErrorsAndFocus } from '@/lib/forms';
import { useUpdatePatient } from '../api/queries';
import {
  checkDetails,
  detailsDraft,
  minimumMonitoringDays,
  type DetailsDraft,
  type DetailsErrors,
} from '../model/carePlan';
import { MONITORING_DAYS_RANGE } from '../model/enrollment';
import type { PatientDetail } from '../model/patient';
import { ParkinsonsFields } from './ParkinsonsFields';
import { SectionCard } from './SectionCard';

interface DetailsSectionProps {
  patient: PatientDetail;
  now: Date;
}

/**
 * Correct the patient's name and phone, change how long monitoring lasts, and
 * record the side Parkinson's affects more and DBS once they're known.
 */
export function DetailsSection({ patient, now }: DetailsSectionProps) {
  const [draft, setDraft] = useState<DetailsDraft>(() => detailsDraft(patient));
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [result, setResult] = useState<string | null>(null);
  const update = useUpdatePatient(patient.id);
  const minimum = minimumMonitoringDays(patient, now);
  const hasParkinsons = patient.conditions.includes('parkinsons');

  const set = (change: Partial<DetailsDraft>) => {
    setResult(null);
    setDraft((d) => ({ ...d, ...change }));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkDetails(draft, patient, now);
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    if (Object.keys(check.update).length === 0) {
      setResult('Nothing has changed.');
      return;
    }
    update.mutate(check.update, { onSuccess: () => setResult('Details saved.') });
  };

  return (
    <SectionCard
      title="Details"
      description={
        hasParkinsons
          ? "Correct contact details, change how long monitoring lasts, or record what's learned about their Parkinson's."
          : 'Correct contact details, or change how long monitoring lasts.'
      }
    >
      <form noValidate onSubmit={submit}>
        <FieldGroup>
          <div className="grid gap-6 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.fullName)}>
              <FieldLabel htmlFor="details-fullName">Full name</FieldLabel>
              <Input
                id="details-fullName"
                autoComplete="off"
                value={draft.fullName}
                aria-invalid={Boolean(errors.fullName)}
                onChange={(event) => set({ fullName: event.target.value })}
              />
              <FieldError>{errors.fullName}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.phone)}>
              <FieldLabel htmlFor="details-phone">Phone</FieldLabel>
              <Input
                id="details-phone"
                type="tel"
                autoComplete="off"
                value={draft.phone}
                aria-invalid={Boolean(errors.phone)}
                onChange={(event) => set({ phone: event.target.value })}
              />
              <FieldError>{errors.phone}</FieldError>
            </Field>
          </div>

          <Field data-invalid={Boolean(errors.monitoringDays)} className="sm:max-w-xs">
            <FieldLabel htmlFor="details-monitoringDays">Monitoring days</FieldLabel>
            <Input
              id="details-monitoringDays"
              inputMode="numeric"
              autoComplete="off"
              disabled={minimum === null}
              value={draft.monitoringDays}
              aria-invalid={Boolean(errors.monitoringDays)}
              aria-describedby="details-monitoringDays-hint"
              onChange={(event) => set({ monitoringDays: event.target.value })}
            />
            <FieldDescription id="details-monitoringDays-hint">
              {minimum === null
                ? 'Monitoring has ended, so its length is fixed.'
                : `${minimum} to ${MONITORING_DAYS_RANGE.max}. It can't end before today.`}
            </FieldDescription>
            <FieldError>{errors.monitoringDays}</FieldError>
          </Field>

          {hasParkinsons && (
            <ParkinsonsFields
              idPrefix="details"
              affectedSide={draft.affectedSide}
              dbs={draft.dbs}
              onChange={set}
            />
          )}

          {update.isError && <ErrorState title="Couldn't save the details" error={update.error} />}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? 'Saving…' : 'Save details'}
            </Button>
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {result}
            </p>
          </div>
        </FieldGroup>
      </form>
    </SectionCard>
  );
}
