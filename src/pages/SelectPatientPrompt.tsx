import { EmptyState } from '@/components/states/EmptyState';
import { useDocumentTitle } from '@/hooks/use-document-title';

/** The right-hand side of the patients area before anyone is selected. */
export function SelectPatientPrompt() {
  useDocumentTitle('Patients · MedNova');

  return (
    <EmptyState
      title="Select a patient"
      description="Choose someone from the list to see their symptoms, doses and watch data."
    />
  );
}
