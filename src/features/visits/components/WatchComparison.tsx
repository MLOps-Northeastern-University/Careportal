import { CircleCheckIcon, TriangleAlertIcon, WatchIcon } from 'lucide-react';
import { useWatchEstimateAt } from '@/features/monitoring';
import { RATING_WORDS, type Visit } from '../model/visit';

// The watch estimates tremor on the patient diary's scale, 0 (none) to 2 (severe); a clinician
// rates rest tremor 0 to 4. The rating as the diary's level: 0 none, 1–2 slight, 3–4 severe.
// They agree when the watch is within this of that level.
const AGREEMENT = 0.5;
const DIARY_LEVEL = [0, 1, 1, 2, 2] as const;
const DIARY_WORDS = ['none', 'slight', 'severe'] as const;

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

function Agreement({ rated, interval }: { rated: number; interval: { tremor: number | null } }) {
  if (interval.tremor === null) {
    return (
      <p className="text-muted-foreground">
        Clinician {rated} ({RATING_WORDS[rated]}). The model scoring that hour gives no tremor
        estimate.
      </p>
    );
  }
  const level = DIARY_LEVEL[rated] ?? 0;
  const difference = Math.abs(interval.tremor - level);
  const agrees = difference <= AGREEMENT;
  return (
    <>
      <p>
        Clinician <strong>{rated}</strong> ({RATING_WORDS[rated]}, {DIARY_WORDS[level]} on the
        diary&apos;s scale) · watch <strong>{interval.tremor.toFixed(1)}</strong> of 2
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
