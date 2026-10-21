import { ChevronRightIcon, ClipboardPlusIcon } from 'lucide-react';
import { useId, useMemo } from 'react';
import { Link } from 'react-router';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { useChartTheme } from '@/components/charts/theme';
import { ErrorState } from '@/components/states/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSignedInUser } from '@/features/auth';
import { userFacingMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useVisits } from '../api/queries';
import { motorScoresChart } from '../charts/motorScores';
import {
  concernsRaised,
  describeMotorScore,
  orthostaticDrop,
  SETTING_LABELS,
  type Visit,
} from '../model/visit';
import { VisitDetails } from './VisitDetails';

interface VisitsSectionProps {
  patientId: string;
  now: Date;
}

/** Every visit: the motor score over time, and each visit's full record. */
export function VisitsSection({ patientId, now }: VisitsSectionProps) {
  const headingId = useId();
  const user = useSignedInUser();
  const { data: visits, error, isPending, refetch } = useVisits(patientId);
  const theme = useChartTheme();
  const chart = useMemo(
    () => (visits ? motorScoresChart(visits, now, theme) : null),
    [visits, now, theme],
  );
  const canRecord = user.role === 'doctor';

  return (
    <section id="visits" aria-labelledby={headingId} className="scroll-mt-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            Visits
          </h2>
          <p className="text-sm text-muted-foreground">
            Clinician ratings and checks from each consultation.
            {!canRecord && ' Doctors record visits.'}
          </p>
        </div>
        {canRecord && (
          <Button asChild>
            <Link to={`/patients/${patientId}/visits/new`}>
              <ClipboardPlusIcon aria-hidden="true" data-icon="inline-start" />
              Record visit
            </Link>
          </Button>
        )}
      </div>

      {isPending && <Skeleton className="h-48 w-full" />}
      {!isPending && !visits && (
        <ErrorState
          title="Couldn't load visits"
          message={userFacingMessage(error)}
          onRetry={() => void refetch()}
        />
      )}
      {visits && visits.length === 0 && (
        <p className="text-muted-foreground">No visits recorded yet.</p>
      )}

      {visits && chart && visits.some((v) => v.updrsPart3Total !== null) && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">MDS-UPDRS Part III over time</h3>
          <ChartLegend items={chart.legend} />
          <Chart option={chart.option} label={chart.label} className="h-52" />
          <ChartTable
            caption="MDS-UPDRS Part III by visit"
            columns={['Visit', 'Part III', 'During the exam', 'Clinician']}
            rows={visits
              .filter((v) => v.updrsPart3Total !== null)
              .map((v) => [
                formatDate(v.visitedAt, now),
                String(v.updrsPart3Total),
                v.medicationState.toUpperCase(),
                v.clinicianName,
              ])}
          />
        </div>
      )}

      {visits && visits.length > 0 && (
        <ul aria-label="Visit history" className="divide-y rounded-lg border bg-card">
          {visits.map((visit) => (
            <VisitRow key={visit.id} patientId={patientId} visit={visit} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function VisitRow({ patientId, visit, now }: { patientId: string; visit: Visit; now: Date }) {
  const drop = orthostaticDrop(visit.bpLying, visit.bpStanding);
  const concerns = concernsRaised(visit);
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          />
          <span className="font-medium">{formatDate(visit.visitedAt, now)}</span>
          <span className="text-sm text-muted-foreground">
            {SETTING_LABELS[visit.setting]} · {visit.clinicianName}
          </span>
          <span className="flex flex-wrap gap-1.5">
            {describeMotorScore(visit) && (
              <Badge variant="outline">Part III {describeMotorScore(visit)}</Badge>
            )}
            {(visit.fallsSinceLastVisit ?? 0) > 0 && (
              <Badge variant="outline" className="text-warning">
                {visit.fallsSinceLastVisit} {visit.fallsSinceLastVisit === 1 ? 'fall' : 'falls'}
              </Badge>
            )}
            {drop?.orthostatic && (
              <Badge variant="outline" className="text-warning">
                BP drop {drop.systolicDrop}/{drop.diastolicDrop}
              </Badge>
            )}
            {concerns.length > 0 && (
              <Badge variant="outline" className="text-warning">
                {concerns.length} {concerns.length === 1 ? 'concern' : 'concerns'}
              </Badge>
            )}
          </span>
        </summary>
        <div className="border-t px-4 py-4">
          <VisitDetails patientId={patientId} visit={visit} now={now} />
        </div>
      </details>
    </li>
  );
}
