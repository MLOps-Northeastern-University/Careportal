import { Stack, Title } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { EmptyState } from '../components/states/EmptyState';

export function PatientsPage() {
  useDocumentTitle('Patients · MedNova');

  return (
    <Stack>
      <Title order={1}>Patients</Title>
      <EmptyState title="No patients yet" description="Registered patients will appear here." />
    </Stack>
  );
}
