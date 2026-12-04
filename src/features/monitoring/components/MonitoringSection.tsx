import type { ReactNode } from 'react';
import { ApiError } from '@/api/errors';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonitoringSummary } from '../api/queries';
import { DoseResponsePanel } from './DoseResponsePanel';
import { OffTimeTrendPanel } from './OffTimeTrendPanel';
import { RawMovementSection } from './RawMovementSection';
import { SymptomTimeline } from './SymptomTimeline';

interface MonitoringSectionProps {
  patientId: string;
  now: Date;
  /** A moment to open the timeline on (a check-in's), or null. */
  focusAt?: Date | null;
  /** Shown right under the timeline: the patient's check-ins. */
  afterTimeline?: ReactNode;
}

/**
 * What the watch and app have recorded, in detail: the day's timeline and the trends.
 * The headline numbers are in the patient's overview (MonitoringSnapshot).
 */
export function MonitoringSection({
  patientId,
  now,
  focusAt = null,
  afterTimeline,
}: MonitoringSectionProps) {
  const { data: summary, error, isPending, refetch } = useMonitoringSummary(patientId);

  if (isPending) {
    return (
      <div role="status" aria-label="Loading monitoring data" className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (!summary) {
    return error instanceof ApiError && error.status === 404 ? (
      <EmptyState
        nothingYet
        title="No monitoring data yet"
        description="Symptoms and doses appear here once the watch first syncs."
      />
    ) : (
      <ErrorState
        title="Couldn't load monitoring data"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-10">
      <SymptomTimeline patientId={patientId} summary={summary} now={now} focusAt={focusAt} />
      {afterTimeline}
      <RawMovementSection patientId={patientId} />
      <div className="grid gap-10 xl:grid-cols-2">
        <DoseResponsePanel patientId={patientId} />
        <OffTimeTrendPanel patientId={patientId} />
      </div>
    </div>
  );
}
