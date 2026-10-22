import { WatchIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatTimeAgo } from '@/lib/format';
import { useMonitoringSummary } from '../api/queries';

// Watches sync every few minutes while worn. A day without one is worth noticing.
const SYNC_OVERDUE_MS = 24 * 60 * 60 * 1000;

interface WatchBadgesProps {
  patientId: string;
  /** Off for patients who haven't enrolled, who have no watch data to ask for. */
  enabled: boolean;
  /** While monitoring runs, how long ago the watch synced matters; afterwards it doesn't. */
  monitoringActive: boolean;
  now: Date;
}

/** Which wrist the watch is on, and when it last synced. Nothing until the data loads. */
export function WatchBadges({ patientId, enabled, monitoringActive, now }: WatchBadgesProps) {
  const { data: summary } = useMonitoringSummary(patientId, enabled);
  if (!summary) return null;

  const synced = summary.lastSyncedAt;
  const overdue = synced !== null && now.getTime() - synced.getTime() > SYNC_OVERDUE_MS;

  return (
    <>
      {summary.watchWrist && (
        <Badge variant="secondary">
          <WatchIcon aria-hidden="true" data-icon="inline-start" />
          Watch on {summary.watchWrist} wrist
        </Badge>
      )}
      {monitoringActive && (
        <Badge variant={synced === null || overdue ? 'destructive' : 'outline'}>
          {synced === null ? 'Never synced' : `Synced ${formatTimeAgo(synced, now)}`}
        </Badge>
      )}
    </>
  );
}
