import { Link } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { Button } from '@/components/ui/button';
import { useDocumentTitle } from '@/hooks/use-document-title';

export function NotFoundPage() {
  useDocumentTitle('Page not found · MedNova');

  return (
    <EmptyState
      title="Page not found"
      description="The address may be mistyped, or the page may have moved."
      action={
        <Button asChild>
          <Link to="/patients">Go to patients</Link>
        </Button>
      }
    />
  );
}
