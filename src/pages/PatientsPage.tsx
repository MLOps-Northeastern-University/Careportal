import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/states/EmptyState';
import { useDocumentTitle } from '@/hooks/use-document-title';

export function PatientsPage() {
  useDocumentTitle('Patients · MedNova');

  return (
    <div className="space-y-6">
      <PageHeader title="Patients" />
      <EmptyState title="No patients yet" description="Registered patients will appear here." />
    </div>
  );
}
