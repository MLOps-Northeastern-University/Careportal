import type { ReactNode } from 'react';
import { formatDate, formatDateTime } from '@/lib/format';
import { monitoringProgress } from '../model/monitoringPeriod';
import { describeParkinsonsDetails } from '../model/parkinsonsDetails';
import type { PatientDetail } from '../model/patient';

interface PatientFactsProps {
  patient: PatientDetail;
  now: Date;
}

/**
 * Monitoring period, enrollment code, phone, side and DBS, and reminders, as label and value. While monitoring
 * runs, the header's badge already says the day and the end, so the period shows here only before and after.
 */
export function PatientFacts({ patient, now }: PatientFactsProps) {
  const progress = monitoringProgress(patient, now);
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-x-8">
      {(!progress || progress.over) && (
        <Fact label="Monitoring">
          <MonitoringPeriod patient={patient} now={now} />
        </Fact>
      )}
      {patient.status === 'pending' && (
        <Fact label="Enrollment code">
          {patient.codeExpiresAt === null
            ? 'Expired'
            : `${patient.codeExpired ? 'Expired' : 'Expires'} ${formatDateTime(patient.codeExpiresAt, now)}`}
        </Fact>
      )}
      <Fact label="Phone">{patient.phone}</Fact>
      <Fact label="Parkinson's">{describeParkinsonsDetails(patient)}</Fact>
      {patient.status !== 'pending' && (
        <Fact label="Dose reminders">
          {patient.pushNotificationsOn ? 'On' : 'Off on their phone'}
        </Fact>
      )}
    </dl>
  );
}

function MonitoringPeriod({ patient, now }: PatientFactsProps) {
  const progress = monitoringProgress(patient, now);
  if (!progress) return <>{patient.monitoringDays} days, from when they enroll</>;

  return (
    <>
      {formatDate(progress.startedAt, now)} to {formatDate(progress.endsAt, now)}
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
