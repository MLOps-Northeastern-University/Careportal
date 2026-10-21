import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/states/EmptyState';
import { useDocumentTitle } from '@/hooks/use-document-title';

export function PatientPage() {
  // The title never includes the patient's name, so it stays out of browser history.
  useDocumentTitle('Patient · MedNova');

  return (
    <div className="space-y-6">
      <PageHeader title="Patient" />
      <EmptyState
        title="No monitoring data yet"
        description="Symptoms, doses and watch data will appear here."
      />
    </div>
  );
}
