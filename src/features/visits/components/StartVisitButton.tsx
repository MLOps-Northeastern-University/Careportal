import { ClipboardPenIcon, ClipboardPlusIcon } from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { isNotAvailable } from '@/api/errors';
import { Button } from '@/components/ui/button';
import { useStartVisit, useVisits } from '../api/queries';
import { isInProgress } from '../model/visit';
import { visitPath } from '../paths';

/**
 * Starts a visit now, for anyone on the care team, and opens it. With one already
 * in progress, it goes back to that one instead: one visit at a time.
 */
export function StartVisitButton({ patientId }: { patientId: string }) {
  const navigate = useNavigate();
  const { data: visits, error } = useVisits(patientId);
  const start = useStartVisit(patientId);
  const current = visits?.find(isInProgress);

  if (current) {
    return (
      <Button asChild>
        <Link to={visitPath(patientId, current.id)}>
          <ClipboardPenIcon aria-hidden="true" data-icon="inline-start" />
          Continue visit
        </Link>
      </Button>
    );
  }
  return (
    <Button
      disabled={!visits || start.isPending}
      title={isNotAvailable(error) ? "Visits aren't available yet" : undefined}
      onClick={() =>
        start.mutate(
          { visitedAt: new Date(), setting: 'clinic' },
          { onSuccess: (visit) => void navigate(visitPath(patientId, visit.id)) },
        )
      }
    >
      <ClipboardPlusIcon aria-hidden="true" data-icon="inline-start" />
      {start.isPending ? 'Starting…' : 'Start visit'}
    </Button>
  );
}
