import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePreference } from '@/lib/preferences';
import { rawMovementState } from '../model/rawMovementState';
import { RawMovementPanel } from './RawMovementPanel';

/**
 * The watch's raw samples, for checking what was sent: collapsed until asked for, since
 * the symptom timeline is what a visit needs. While collapsed nothing is fetched.
 */
export function RawMovementSection({ patientId }: { patientId: string }) {
  const shown = usePreference(rawMovementState) === 'shown';
  return (
    <div className="space-y-3">
      <Button
        variant="ghost"
        size="sm"
        aria-expanded={shown}
        aria-controls="raw-movement"
        onClick={() => rawMovementState.set(shown ? 'hidden' : 'shown')}
      >
        {shown ? (
          <ChevronDownIcon aria-hidden="true" className="size-4" />
        ) : (
          <ChevronRightIcon aria-hidden="true" className="size-4" />
        )}
        {shown ? 'Hide raw movement' : 'Show raw movement'}
      </Button>
      <div id="raw-movement">{shown && <RawMovementPanel patientId={patientId} />}</div>
    </div>
  );
}
