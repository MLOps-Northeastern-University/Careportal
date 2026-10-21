import { MessageSquareIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useId } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError } from '@/api/errors';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  PatientFacts,
  PatientHeader,
  PrescriptionSection,
  usePatient,
  type PatientDetail,
} from '@/features/patients';
import { MonitoringSection, WatchBadges } from '@/features/monitoring';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';

/** 404 for an unknown patient, 422 for an address whose ID isn't a valid UUID. */
function isUnknownPatient(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 422);
}

export function PatientPage() {
  const { patientId = '' } = useParams();
  // The title never includes the patient's name, so it stays out of browser history.
  useDocumentTitle('Patient · MedNova');

  const { data: patient, error, isPending, refetch } = usePatient(patientId);

  if (isPending) return <PatientSkeleton />;
  if (!patient) {
    return isUnknownPatient(error) ? (
      <EmptyState
        title="Patient not found"
        description="They may have been removed, or the link may be wrong."
        action={
          <Button asChild variant="outline">
            <Link to="/patients">Back to patients</Link>
          </Button>
        }
      />
    ) : (
      <ErrorState
        title="Couldn't load this patient"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  // Keyed by patient, so nothing typed for one patient carries over to the next.
  return <PatientView key={patient.id} patient={patient} />;
}

function PatientView({ patient }: { patient: PatientDetail }) {
  const now = useNow();
  const headingId = useId();
  // Patients who haven't enrolled have no watch yet, so there's nothing to ask for.
  const enrolled = patient.status !== 'pending';

  return (
    <article aria-labelledby={headingId} className="space-y-6">
      <PatientHeader
        patient={patient}
        now={now}
        headingId={headingId}
        actions={
          <>
            {enrolled && (
              <Button asChild variant="outline">
                <Link to={`/patients/${patient.id}/messages`}>
                  <MessageSquareIcon aria-hidden="true" data-icon="inline-start" />
                  Messages
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link to={`/patients/${patient.id}/care-plan`}>
                <SlidersHorizontalIcon aria-hidden="true" data-icon="inline-start" />
                Care plan
              </Link>
            </Button>
          </>
        }
        badges={
          <WatchBadges
            patientId={patient.id}
            enabled={enrolled}
            monitoringActive={patient.status === 'active'}
            now={now}
          />
        }
      />
      <Separator />
      <PatientFacts patient={patient} now={now} />
      <Separator />
      {enrolled && (
        <>
          <MonitoringSection patientId={patient.id} now={now} />
          <Separator />
        </>
      )}
      <PrescriptionSection patient={patient} />
    </article>
  );
}

function PatientSkeleton() {
  return (
    <div role="status" aria-label="Loading patient" className="space-y-4">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-5 w-80 max-w-full" />
      <Skeleton className="h-5 w-40" />
      <Skeleton className="mt-6 h-32 w-full" />
    </div>
  );
}
