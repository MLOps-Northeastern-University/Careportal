import { Button } from '@mantine/core';
import { useDocumentTitle } from '@mantine/hooks';
import { Link } from 'react-router';
import { EmptyState } from '../components/states/EmptyState';

export function NotFoundPage() {
  useDocumentTitle('Page not found · MedNova');

  return (
    <EmptyState
      title="Page not found"
      description="The address may be mistyped, or the page may have moved."
      action={
        <Button component={Link} to="/patients">
          Go to patients
        </Button>
      }
    />
  );
}
