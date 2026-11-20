import { PlusIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { usePatientList } from '@/features/patients';
import { useBookAppointment } from '../api/queries';
import { bookingDraft } from '../model/appointments';
import { BookingDialog } from './BookingDialog';

interface NewAppointmentButtonProps {
  now: Date;
  /** On a patient's page, theirs. Without one, the form asks which patient. */
  patient?: { id: string; name: string };
}

/** Book an appointment nobody asked for: a follow-up, or one agreed on the phone. */
export function NewAppointmentButton({ now, patient }: NewAppointmentButtonProps) {
  const book = useBookAppointment();
  // The picker writes here, so the form's save reads the patient chosen when it's sent.
  const chosen = useRef<string>('');
  return (
    <BookingDialog
      trigger={
        <Button variant={patient ? 'outline' : 'default'} size={patient ? 'sm' : 'default'}>
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New appointment
        </Button>
      }
      title={patient ? `New appointment for ${patient.name}` : 'New appointment'}
      description="It shows on the Care tab of their CareLoop app, with reminders the day before and two hours before."
      submitLabel="Book it"
      initial={() => {
        chosen.current = patient?.id ?? '';
        return bookingDraft({}, now);
      }}
      extra={patient ? undefined : <PatientPicker onChange={(id) => (chosen.current = id)} />}
      extraError={() => (chosen.current ? null : 'Choose the patient first.')}
      save={(booking) => book.mutateAsync({ patientId: chosen.current, booking })}
    />
  );
}

/** Patients still being followed: waiting to enroll or monitoring now. */
function PatientPicker({ onChange }: { onChange: (patientId: string) => void }) {
  const id = useId();
  const [value, setValue] = useState('');
  const { data, isPending } = usePatientList({});
  const patients = (data?.patients ?? []).filter((p) => p.status !== 'ended');
  return (
    <Field>
      <FieldLabel htmlFor={`${id}-patient`}>Patient</FieldLabel>
      <NativeSelect
        id={`${id}-patient`}
        className="w-full"
        value={value}
        disabled={isPending}
        onChange={(event) => {
          setValue(event.target.value);
          onChange(event.target.value);
        }}
      >
        <NativeSelectOption value="">{isPending ? 'Loading…' : 'Choose…'}</NativeSelectOption>
        {patients.map((p) => (
          <NativeSelectOption key={p.id} value={p.id}>
            {p.fullName}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
