import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBookAppointment } from '../api/queries';
import { BookingDialog } from './BookingDialog';

interface NewAppointmentButtonProps {
  /** On a patient's page, theirs. Without one, the form asks which patient. */
  patient?: { id: string; name: string };
}

/** Book an appointment nobody asked for: a follow-up, or one agreed on the phone. */
export function NewAppointmentButton({ patient }: NewAppointmentButtonProps) {
  const book = useBookAppointment();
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
      submitLabel="Book appointment"
      patient={patient}
      save={(patientId, booking) => book.mutateAsync({ patientId, booking })}
    />
  );
}
