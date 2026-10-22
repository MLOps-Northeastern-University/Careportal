import { Skeleton } from '@/components/ui/skeleton';
import { useMonitoringSummary } from '../api/queries';
import { SummaryTiles } from './SummaryTiles';

/**
 * The four headline numbers on their own, for the patient's overview. Quiet when
 * there's nothing yet; the monitoring section further down explains why.
 */
export function MonitoringSnapshot({ patientId }: { patientId: string }) {
  const { data: summary, isPending } = useMonitoringSummary(patientId);

  if (isPending) return <Skeleton className="h-28 w-full" />;
  if (!summary) {
    return (
      <div className="space-y-1">
        <h3 className="text-sm text-muted-foreground">From the watch</h3>
        <p className="text-muted-foreground">No watch data yet.</p>
      </div>
    );
  }
  return <SummaryTiles summary={summary} compact />;
}
