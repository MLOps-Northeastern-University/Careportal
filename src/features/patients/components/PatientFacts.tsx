import type { ReactNode } from 'react';
import { formatDate, formatDateTime } from '@/lib/format';
import { monitoringProgress } from '../model/monitoringPeriod';
import { describeDbs, describeSide } from '../model/parkinsons';
import type { PatientDetail } from '../model/patient';

interface PatientFactsProps {
  patient: PatientDetail;
  now: Date;
}

/**
 * Monitoring period, enrollment code, phone, reminders and, for Parkinson's, the
 * side it affects more and DBS, as a list of label and value.
 */
export function PatientFacts({ patient, now }: PatientFactsProps) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-x-8">
      <Fact label="Monitoring">
        <MonitoringPeriod patient={patient} now={now} />
      </Fact>
      {patient.status === 'pending' && (
        <Fact label="Enrollment code">
          {patient.codeExpiresAt === null
            ? 'Expired'
            : `${patient.codeExpired ? 'Expired' : 'Expires'} ${formatDateTime(patient.codeExpiresAt, now)}`}
        </Fact>
      )}
      <Fact label="Phone">{patient.phone}</Fact>
      {patient.status !== 'pending' && (
        <Fact label="Dose reminders">
          {patient.pushNotificationsOn ? 'On' : 'Off on their phone'}
        </Fact>
      )}
      {patient.conditions.includes('parkinsons') && (
        <>
          <Fact label="Side affected more">{describeSide(patient.affectedSide)}</Fact>
          <Fact label="DBS">{describeDbs(patient.dbs)}</Fact>
        </>
      )}
    </dl>
  );
}

function MonitoringPeriod({ patient, now }: PatientFactsProps) {
  const progress = monitoringProgress(patient, now);
  if (!progress) return <>{patient.monitoringDays} days, from when they enroll</>;

  const range = `${formatDate(progress.startedAt, now)} to ${formatDate(progress.endsAt, now)}`;
  return progress.over ? (
    <>{range}</>
  ) : (
    <>
      Day {progress.day} of {progress.totalDays} · ends {formatDate(progress.endsAt, now)}
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
