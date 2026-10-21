import { Link } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { Button } from '@/components/ui/button';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useAuth } from '../useAuth';
import { homePath, type PortalArea } from '../model/session';

const EXPLANATIONS: Record<PortalArea, { title: string; description: string }> = {
  patients: {
    title: 'Patient data is for clinicians',
    description:
      'Admin accounts manage staff, models and settings, but see no patient data. Ask another admin if you need a clinician role too.',
  },
  admin: {
    title: 'This area is for admins',
    description: 'Staff accounts, the audit log, models and settings are managed by admins.',
  },
};

/** Shown instead of a page the signed-in role can't use. */
export function NoAccess({ area }: { area: PortalArea }) {
  useDocumentTitle('No access · MedNova');
  const { user } = useAuth();
  const { title, description } = EXPLANATIONS[area];

  return (
    <EmptyState
      title={title}
      description={description}
      action={
        user && (
          <Button asChild variant="outline">
            <Link to={homePath(user)}>Go to your start page</Link>
          </Button>
        )
      }
    />
  );
}
