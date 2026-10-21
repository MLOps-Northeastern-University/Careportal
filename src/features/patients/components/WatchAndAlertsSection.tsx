import { useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { userFacingMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { showErrorsAndFocus } from '@/lib/forms';
import { useCarePlan, useReplaceCarePlan } from '../api/queries';
import {
  carePlanDraft,
  checkCarePlan,
  THRESHOLDS,
  type CarePlan,
  type CarePlanDraft,
  type CarePlanErrors,
  type Wrist,
} from '../model/carePlan';
import { SectionCard } from './SectionCard';

const WRISTS: { value: Wrist; label: string }[] = [
  { value: 'left', label: 'Left wrist' },
  { value: 'right', label: 'Right wrist' },
];

interface WatchAndAlertsSectionProps {
  patientId: string;
  now: Date;
}

/** Which wrist the watch is on, and when the patient is flagged for review. */
export function WatchAndAlertsSection({ patientId, now }: WatchAndAlertsSectionProps) {
  const { data: plan, error, isPending, refetch } = useCarePlan(patientId);

  return (
    <SectionCard
      title="Watch and alerts"
      description="The watch's wrist changes how its readings are read. Alerts decide when the patient is flagged in the list."
    >
      {isPending ? (
        <LoadingState label="Loading the care plan…" />
      ) : plan ? (
        // Keyed by save time, so the form restarts from what was saved.
        <CarePlanForm
          key={plan.updatedAt?.getTime() ?? 0}
          patientId={patientId}
          plan={plan}
          now={now}
        />
      ) : (
        <ErrorState
          title="Couldn't load the care plan"
          message={userFacingMessage(error)}
          onRetry={() => void refetch()}
        />
      )}
    </SectionCard>
  );
}

function CarePlanForm({ patientId, plan, now }: { patientId: string; plan: CarePlan; now: Date }) {
  const [draft, setDraft] = useState<CarePlanDraft>(() => carePlanDraft(plan));
  const [errors, setErrors] = useState<CarePlanErrors>({});
  const replace = useReplaceCarePlan(patientId);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkCarePlan(draft);
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    replace.mutate(check.update);
  };

  return (
    <form noValidate onSubmit={submit}>
      <FieldGroup>
        <FieldSet data-invalid={Boolean(errors.watchWrist)}>
          <FieldLegend variant="label">Watch worn on</FieldLegend>
          <RadioGroup
            className="flex flex-wrap gap-6"
            value={draft.watchWrist}
            aria-invalid={Boolean(errors.watchWrist)}
            onValueChange={(value) => setDraft((d) => ({ ...d, watchWrist: value as Wrist }))}
          >
            {WRISTS.map((wrist) => (
              <Field key={wrist.value} orientation="horizontal" className="w-auto">
                <RadioGroupItem id={`wrist-${wrist.value}`} value={wrist.value} />
                <FieldLabel htmlFor={`wrist-${wrist.value}`} className="font-normal">
                  {wrist.label}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
          <FieldError>{errors.watchWrist}</FieldError>
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Flag for review when</FieldLegend>
          <FieldDescription>
            {plan.usesClinicDefaults
              ? "These are the clinic's defaults. Changing them here changes them for this patient only."
              : 'Set for this patient.'}
          </FieldDescription>
          <div className="grid gap-6 sm:grid-cols-2">
            {THRESHOLDS.map((t) => (
              <Field key={t.key} data-invalid={Boolean(errors[t.key])}>
                <FieldLabel htmlFor={`threshold-${t.key}`}>
                  {t.label} ({t.unit === 'hours' ? 'hours' : '%'})
                </FieldLabel>
                <Input
                  id={`threshold-${t.key}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.thresholds[t.key]}
                  aria-invalid={Boolean(errors[t.key])}
                  aria-describedby={`threshold-${t.key}-hint`}
                  onChange={(event) =>
                    setDraft((d) => ({
                      ...d,
                      thresholds: { ...d.thresholds, [t.key]: event.target.value },
                    }))
                  }
                />
                <FieldDescription id={`threshold-${t.key}-hint`}>{t.hint}</FieldDescription>
                <FieldError>{errors[t.key]}</FieldError>
              </Field>
            ))}
          </div>
        </FieldSet>

        {replace.isError && (
          <ErrorState
            title="Couldn't save the care plan"
            message={userFacingMessage(replace.error)}
          />
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={replace.isPending}>
            {replace.isPending ? 'Saving…' : 'Save watch and alerts'}
          </Button>
          {plan.updatedBy && plan.updatedAt && (
            <p aria-live="polite" className="text-sm text-muted-foreground">
              Last changed by {plan.updatedBy}, {formatDate(plan.updatedAt, now)}.
            </p>
          )}
        </div>
      </FieldGroup>
    </form>
  );
}
