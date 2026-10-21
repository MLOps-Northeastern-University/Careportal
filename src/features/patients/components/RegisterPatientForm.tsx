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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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

interface RegisterPatientFormProps {
  onRegistered: (code: EnrollmentCode, patientName: string) => void;
  onCancel: () => void;
}

/** Name, phone, age, sex and monitoring length: what the Backend needs to register someone. */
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

  return (
    <form noValidate onSubmit={submit} className="max-w-xl">
      <FieldGroup>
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
          <FieldError>{errors.phone}</FieldError>
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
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

          <Field data-invalid={Boolean(errors.monitoringDays)}>
            <FieldLabel htmlFor="register-monitoringDays">Monitoring days</FieldLabel>
            <Input
              {...field('monitoringDays')}
              inputMode="numeric"
              autoComplete="off"
              aria-describedby="register-monitoringDays-hint"
              value={draft.monitoringDays}
              onChange={(event) => set({ monitoringDays: event.target.value })}
            />
            <FieldDescription id="register-monitoringDays-hint">
              From when they enroll. {REGISTRATION_LIMITS.monitoringDays.min} to{' '}
              {REGISTRATION_LIMITS.monitoringDays.max}.
            </FieldDescription>
            <FieldError>{errors.monitoringDays}</FieldError>
          </Field>
        </div>

        <FieldSet data-invalid={Boolean(errors.sex)}>
          <FieldLegend variant="label">Sex</FieldLegend>
          <RadioGroup
            className="flex flex-wrap gap-6"
            value={draft.sex}
            aria-invalid={Boolean(errors.sex)}
            onValueChange={(value) => set({ sex: value as RegistrationDraft['sex'] })}
          >
            {SEX_OPTIONS.map((option) => (
              <Field key={option.value} orientation="horizontal" className="w-auto">
                <RadioGroupItem id={`register-sex-${option.value}`} value={option.value} />
                <FieldLabel htmlFor={`register-sex-${option.value}`} className="font-normal">
                  {option.label}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
          <FieldError>{errors.sex}</FieldError>
        </FieldSet>

        <Field>
          <FieldLabel>Condition</FieldLabel>
          <p>Parkinson&apos;s disease</p>
        </Field>

        {register.isError && (
          <ErrorState
            title="Couldn't register the patient"
            message={userFacingMessage(register.error)}
          />
        )}

        <div className="flex gap-2">
          <Button type="submit" disabled={register.isPending}>
            {register.isPending ? 'Registering…' : 'Register and get code'}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
