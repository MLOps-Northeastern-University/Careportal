import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format';
import { describeConditions } from '../model/conditions';
import { monitoringProgress } from '../model/monitoringPeriod';
import { describeAgeAndSex, describeStatus, type PatientDetail } from '../model/patient';

interface PatientHeaderProps {
  patient: PatientDetail;
  now: Date;
  /** For the page to label itself with the patient's name. */
  headingId?: string;
  /** Extra badges after the status, e.g. which wrist the watch is on. */
  badges?: ReactNode;
  /** Buttons on the right, e.g. "Record clinician rating". */
  actions?: ReactNode;
}

/** The patient's name, who they are at a glance, and where they are in monitoring. */
export function PatientHeader({ patient, now, headingId, badges, actions }: PatientHeaderProps) {
  const about = [describeAgeAndSex(patient), describeConditions(patient.conditions)]
    .filter(Boolean)
    .join(' · ');

  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 space-y-2">
        <h1 id={headingId} className="text-2xl font-semibold tracking-tight">
          {patient.fullName}
        </h1>
        <p className="text-muted-foreground">{about}</p>
        <div className="flex flex-wrap gap-2">
          <StatusBadge patient={patient} now={now} />
          {badges}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

function StatusBadge({ patient, now }: { patient: PatientDetail; now: Date }) {
  const progress = monitoringProgress(patient, now);

  if (patient.status === 'pending') {
    return (
      <Badge variant={patient.codeExpired ? 'destructive' : 'secondary'}>
        {describeStatus(patient)}
      </Badge>
    );
  }
  if (!progress || progress.over) {
    return (
      <Badge variant="secondary">
        {!progress
          ? 'Monitoring ended'
          : progress.stoppedEarly
            ? `Monitoring stopped ${formatDate(progress.endsAt, now)} · day ${progress.day} of ${progress.totalDays}`
            : `Monitoring ended ${formatDate(progress.endsAt, now)}`}
      </Badge>
    );
  }
  return (
    <Badge variant="outline">
      Day {progress.day} of {progress.totalDays} · ends {formatDate(progress.endsAt, now)}
    </Badge>
  );
}
