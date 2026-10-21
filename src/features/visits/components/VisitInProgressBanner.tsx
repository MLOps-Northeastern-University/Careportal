import { ClipboardPenIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/format';
import { useVisits } from '../api/queries';
import { isInProgress } from '../model/visit';
import { visitPath } from '../paths';

/** Says a visit is open for this patient, and who started it, with the way back in. */
export function VisitInProgressBanner({ patientId, now }: { patientId: string; now: Date }) {
  const { data: visits } = useVisits(patientId);
  const current = visits?.find(isInProgress);
  if (!current) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-wash px-4 py-3"
    >
      <p className="flex items-center gap-2.5 text-sm">
        <ClipboardPenIcon aria-hidden="true" className="size-4 text-primary" />
        <span>
          <span className="font-medium">Visit in progress</span>
          <span className="text-muted-foreground">
            {' '}
            · started {formatDateTime(current.startedAt, now)} by {current.startedByName}
          </span>
        </span>
      </p>
      <Button asChild size="sm" variant="outline">
        <Link to={visitPath(patientId, current.id)}>Continue visit</Link>
      </Button>
    </div>
  );
}
