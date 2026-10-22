import { TriangleAlertIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useVisits } from '../api/queries';
import {
  concernsRaised,
  describeMotorScore,
  HOEHN_YAHR_STAGES,
  isSigned,
  MEDICATION_STATE_LABELS,
  orthostaticDrop,
  SETTING_LABELS,
} from '../model/visit';

/**
 * The clinician's side at a glance, in the patient's overview: the latest visit's
 * motor score, stage, falls, blood pressure on standing, concerns, next visit, and
 * the plan made then, which is where the next visit picks up.
 */
export function LastVisitSummary({ patientId, now }: { patientId: string; now: Date }) {
  const headingId = useId();
  const { data: visits, isPending, isError } = useVisits(patientId);

  if (isPending) return <Skeleton className="h-20 w-full" />;
  // The visits section below shows the error; this summary just stays out of the way.
  if (isError) return null;

  // A visit in progress is still being filled in: the last one is the last signed.
  const [last, previous] = visits.filter(isSigned);
  if (!last) {
    return (
      <section aria-labelledby={headingId} className="space-y-1">
        <h3 id={headingId} className="text-sm text-muted-foreground">
          Last visit
        </h3>
        <p>No visits recorded yet.</p>
      </section>
    );
  }

  const drop = orthostaticDrop(last.bpLying, last.bpStanding);
  const concerns = concernsRaised(last);
  const stage = HOEHN_YAHR_STAGES.find((s) => s.value === last.hoehnYahr);

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-sm text-muted-foreground">
        Last visit · {formatDate(last.visitedAt, now)}, {SETTING_LABELS[last.setting].toLowerCase()}
        , {MEDICATION_STATE_LABELS[last.medicationState]} · {last.clinicianName}
      </h3>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] sm:gap-x-8">
        <Item label="MDS-UPDRS Part III">
          {describeMotorScore(last) ?? 'Not rated'}
          {previous && describeMotorScore(previous) && (
            <span className="block text-sm text-muted-foreground">
              Was {describeMotorScore(previous)}, {formatDate(previous.visitedAt, now)}
            </span>
          )}
        </Item>
        <Item label="Hoehn and Yahr">{stage ? `Stage ${stage.value}` : 'Not rated'}</Item>
        <Item label="Falls since last visit" warn={(last.fallsSinceLastVisit ?? 0) > 0}>
          {last.fallsSinceLastVisit ?? 'Not asked'}
          {last.freezingOfGait && <span className="block text-sm">Freezing of gait</span>}
        </Item>
        <Item label="Blood pressure on standing" warn={drop?.orthostatic === true}>
          {drop ? `Drops ${drop.systolicDrop}/${drop.diastolicDrop}` : 'Not measured'}
          {drop?.orthostatic && <span className="block text-sm">Orthostatic hypotension</span>}
        </Item>
        <Item label="Concerns raised" warn={concerns.length > 0}>
          {concerns.length ? concerns.join(', ') : 'None'}
        </Item>
        <Item label="Next visit">
          {last.nextVisitOn
            ? formatDate(new Date(`${last.nextVisitOn}T12:00:00`), now)
            : 'Not booked'}
        </Item>
      </dl>
      {last.plan && (
        <figure className="space-y-1 border-l-2 border-primary/50 pl-3">
          <figcaption className="text-sm text-muted-foreground">Plan from that visit</figcaption>
          <blockquote className="text-pretty">{last.plan}</blockquote>
        </figure>
      )}
    </section>
  );
}

function Item({
  label,
  warn = false,
  children,
}: {
  label: string;
  warn?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn('flex gap-1.5', warn && 'text-warning')}>
        {warn && <TriangleAlertIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />}
        <span>
          {warn && <span className="sr-only">Worth a look: </span>}
          {children}
        </span>
      </dd>
    </div>
  );
}
