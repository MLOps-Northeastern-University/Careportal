import { PageHeader } from '@/components/PageHeader';
import { AppointmentsBoard, NewAppointmentButton } from '@/features/appointments';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';

export function AppointmentsPage() {
  useDocumentTitle('Appointments · MedNova');
  const now = useNow();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <PageHeader
        title="Appointments"
        description="Book what patients ask for in the CareLoop app, and manage what's booked."
        actions={<NewAppointmentButton now={now} />}
      />
      <AppointmentsBoard now={now} />
    </div>
  );
}
