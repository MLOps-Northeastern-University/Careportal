import { CircleCheckIcon, TriangleAlertIcon, WatchIcon } from 'lucide-react';
import { useWatchEstimateAt } from '@/features/monitoring';
import { RATING_WORDS, type Visit } from '../model/visit';

// A clinician's 0–4 rating and the watch's estimate agree when they're this close,
// or when the rating falls inside the model's uncertainty band.
const AGREEMENT = 0.75;

/**
 * The clinician's rest tremor rating beside what the watch estimated at that moment.
 * Each pair is a check of the watch model against a clinician.
 */
export function WatchComparison({ patientId, visit }: { patientId: string; visit: Visit }) {
  const estimate = useWatchEstimateAt(
    patientId,
    visit.restTremorScore === null ? null : visit.visitedAt,
  );
  if (visit.restTremorScore === null) return null;

  const rated = visit.restTremorScore;
  return (
    <div className="space-y-1 rounded-lg bg-muted/60 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <WatchIcon aria-hidden="true" className="size-4" />
        Rest tremor: clinician and watch
      </p>
      {estimate.status === 'loading' && (
        <p className="text-muted-foreground">Looking up the watch data…</p>
      )}
      {estimate.status === 'none' && (
        <p className="text-muted-foreground">
          Clinician {rated} ({RATING_WORDS[rated]}). No watch data for that moment: the visit was
          outside monitoring, or the watch was off.
        </p>
      )}
      {estimate.status === 'found' && <Agreement rated={rated} interval={estimate.interval} />}
    </div>
  );
}

function Agreement({
  rated,
  interval,
}: {
  rated: number;
  interval: { tremor: number; tremorLow: number; tremorHigh: number };
}) {
  const difference = Math.abs(interval.tremor - rated);
  const inBand = rated >= interval.tremorLow && rated <= interval.tremorHigh;
  const agrees = inBand || difference <= AGREEMENT;
  return (
    <>
      <p>
        Clinician <strong>{rated}</strong> ({RATING_WORDS[rated]}) · watch{' '}
        <strong>{interval.tremor.toFixed(1)}</strong> (range {interval.tremorLow.toFixed(1)} to{' '}
        {interval.tremorHigh.toFixed(1)})
      </p>
      <p
        className={
          agrees
            ? 'flex items-center gap-1.5 text-primary'
            : 'flex items-center gap-1.5 text-warning'
        }
      >
        {agrees ? (
          <CircleCheckIcon aria-hidden="true" className="size-4" />
        ) : (
          <TriangleAlertIcon aria-hidden="true" className="size-4" />
        )}
        {agrees
          ? 'The watch agrees with the clinician.'
          : `They differ by ${difference.toFixed(1)}: the watch may be off for this patient.`}
      </p>
    </>
  );
}
