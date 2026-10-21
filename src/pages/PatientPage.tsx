import { Stack, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { EmptyState } from '../components/states/EmptyState';

export function PatientPage() {
  // The title never includes the patient's name, so it stays out of browser history.
  useDocumentTitle('Patient · MedNova');

  return (
    <Stack>
      <Title order={1}>Patient</Title>
      <EmptyState
        title="No monitoring data yet"
        description="Symptoms, doses and watch data will appear here."
      />
    </Stack>
  );
}
