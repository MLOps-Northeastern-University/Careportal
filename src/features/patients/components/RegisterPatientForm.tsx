import { useState, type FormEvent, type ReactNode } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { userFacingMessage } from '@/lib/errors';
import { showErrorsAndFocus } from '@/lib/forms';
import { useRegisterPatient } from '../api/queries';
import type { EnrollmentCode } from '../model/enrollment';
import {
  checkRegistration,
  emptyRegistration,
  REGISTRATION_LIMITS,
  SEX_OPTIONS,
  type RegistrationDraft,
  type RegistrationErrors,
} from '../model/registrationForm';
import { ParkinsonsFields } from './ParkinsonsFields';
import { RegistrationSteps } from './RegistrationSteps';

/** Common monitoring lengths, one click each. Any other length can be typed. */
const MONITORING_PRESETS = [14, 30, 60, 90];

interface RegisterPatientFormProps {
  onRegistered: (code: EnrollmentCode, patientName: string) => void;
  onCancel: () => void;
}

/**
 * Name, phone, age, sex and monitoring length: what the Backend needs to register
 * someone, and the more affected side and DBS if known. Beside it, what happens
 * after, so the nurse can tell the patient.
 */
export function RegisterPatientForm({ onRegistered, onCancel }: RegisterPatientFormProps) {
  const [draft, setDraft] = useState<RegistrationDraft>(emptyRegistration);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const register = useRegisterPatient();

  const set = (change: Partial<RegistrationDraft>) => setDraft((d) => ({ ...d, ...change }));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkRegistration(draft);
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    register.mutate(check.patient, {
      onSuccess: (code) => onRegistered(code, check.patient.fullName),
    });
  };

  const field = (name: keyof RegistrationDraft) => ({
    id: `register-${name}`,
    'aria-invalid': Boolean(errors[name]),
  });
  const days = /^\d+$/.test(draft.monitoringDays.trim()) ? Number(draft.monitoringDays) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <form noValidate onSubmit={submit} className="rounded-xl border bg-card">
        <Section title="Patient" description="Only what's needed to find them and reach them.">
          <Field data-invalid={Boolean(errors.fullName)}>
            <FieldLabel htmlFor="register-fullName">Full name</FieldLabel>
            <Input
              {...field('fullName')}
              autoComplete="off"
              maxLength={REGISTRATION_LIMITS.nameLength}
              value={draft.fullName}
              onChange={(event) => set({ fullName: event.target.value })}
            />
            <FieldError>{errors.fullName}</FieldError>
          </Field>

          <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Field data-invalid={Boolean(errors.phone)}>
              <FieldLabel htmlFor="register-phone">Phone</FieldLabel>
              <Input
                {...field('phone')}
                type="tel"
                autoComplete="off"
                maxLength={REGISTRATION_LIMITS.phoneLength.max}
                value={draft.phone}
                onChange={(event) => set({ phone: event.target.value })}
              />
              <FieldDescription>For reminders and the care team&apos;s calls.</FieldDescription>
              <FieldError>{errors.phone}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.age)}>
              <FieldLabel htmlFor="register-age">Age</FieldLabel>
              <Input
                {...field('age')}
                inputMode="numeric"
                autoComplete="off"
                value={draft.age}
                onChange={(event) => set({ age: event.target.value })}
              />
              <FieldError>{errors.age}</FieldError>
            </Field>
          </div>

          <FieldSet data-invalid={Boolean(errors.sex)}>
            <FieldLegend variant="label">Sex</FieldLegend>
            <RadioGroup
              className="grid grid-cols-3 gap-2"
              value={draft.sex}
              aria-invalid={Boolean(errors.sex)}
              onValueChange={(value) => set({ sex: value as RegistrationDraft['sex'] })}
            >
              {SEX_OPTIONS.map((option) => (
                <FieldLabel key={option.value} htmlFor={`register-sex-${option.value}`}>
                  <Field orientation="horizontal">
                    <FieldTitle
                      id={`register-sex-${option.value}-label`}
                      className="flex-1 font-normal"
                    >
                      {option.label}
                    </FieldTitle>
                    <RadioGroupItem
                      id={`register-sex-${option.value}`}
                      value={option.value}
                      aria-labelledby={`register-sex-${option.value}-label`}
                      aria-invalid={Boolean(errors.sex)}
                    />
                  </Field>
                </FieldLabel>
              ))}
            </RadioGroup>
            <FieldError>{errors.sex}</FieldError>
          </FieldSet>

          <div className="space-y-0.5 rounded-lg bg-muted/60 px-3 py-2.5 text-sm">
            <p>
              <span className="text-muted-foreground">Condition </span>
              <span className="font-medium">Parkinson&apos;s disease</span>
            </p>
            <p className="text-xs text-muted-foreground">
              The only condition MedNova monitors for now.
            </p>
          </div>
        </Section>

        <Section
          title="Parkinson's"
          description="The model needs both to score the watch's data. If you don't know yet, set them later in the care plan."
          divided
        >
          <ParkinsonsFields
            idPrefix="register"
            value={{ affectedSide: draft.affectedSide, dbs: draft.dbs }}
            onChange={set}
          />
        </Section>

        <Section
          title="Monitoring"
          description="How long the watch follows them, from the day they enroll."
          divided
        >
          <Field data-invalid={Boolean(errors.monitoringDays)}>
            <FieldLabel htmlFor="register-monitoringDays">Monitoring days</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                {...field('monitoringDays')}
                inputMode="numeric"
                autoComplete="off"
                aria-describedby="register-monitoringDays-hint"
                className="w-24 tabular-nums"
                value={draft.monitoringDays}
                onChange={(event) => set({ monitoringDays: event.target.value })}
              />
              <ToggleGroup
                type="single"
                variant="outline"
                aria-label="Common lengths"
                value={days !== null && MONITORING_PRESETS.includes(days) ? String(days) : ''}
                onValueChange={(value) => value && set({ monitoringDays: value })}
              >
                {MONITORING_PRESETS.map((preset) => (
                  <ToggleGroupItem key={preset} value={String(preset)} className="px-3">
                    {preset} days
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            <FieldDescription id="register-monitoringDays-hint">
              {REGISTRATION_LIMITS.monitoringDays.min} to {REGISTRATION_LIMITS.monitoringDays.max}.
              It can be changed later in the care plan.
            </FieldDescription>
            <FieldError>{errors.monitoringDays}</FieldError>
          </Field>
        </Section>

        {register.isError && (
          <div className="px-5 pb-5 sm:px-6">
            <ErrorState
              title="Couldn't register the patient"
              message={userFacingMessage(register.error)}
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 sm:px-6">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={register.isPending}>
            {register.isPending ? 'Registering…' : 'Register and get code'}
          </Button>
        </div>
      </form>

      <RegistrationSteps monitoringDays={days} />
    </div>
  );
}

function Section({
  title,
  description,
  divided,
  children,
}: {
  title: string;
  description: string;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset className={divided ? 'space-y-5 border-t p-5 sm:p-6' : 'space-y-5 p-5 sm:p-6'}>
      <legend className="float-left mb-5 w-full">
        <span className="block text-base font-semibold">{title}</span>
        <span className="block text-sm text-muted-foreground">{description}</span>
      </legend>
      <div className="clear-both space-y-5">{children}</div>
    </fieldset>
  );
}
