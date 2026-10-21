import { ArrowLeftIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSignedInUser } from '@/features/auth';
import { usePatient } from '@/features/patients';
import { isInProgress, useVisits, VisitWorkspace } from '@/features/visits';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';

/** One visit in progress, for any clinician to carry on with. The Backend checks roles too. */
export function VisitPage() {
  const { patientId = '', visitId = '' } = useParams();
  useDocumentTitle('Visit · MedNova');
  const user = useSignedInUser();
  const now = useNow();
  const navigate = useNavigate();
  const patient = usePatient(patientId);
  const visits = useVisits(patientId);
  const back = `/patients/${patientId}`;

  if (patient.isPending || visits.isPending) return <Skeleton className="h-8 w-64" />;
  if (!patient.data || !visits.data) {
    return (
      <ErrorState
        title="Couldn't load this visit"
        message={userFacingMessage(patient.error ?? visits.error)}
        onRetry={() => void (patient.data ? visits.refetch() : patient.refetch())}
      />
    );
  }

  const visit = visits.data.find((v) => v.id === visitId);
  if (!visit || !isInProgress(visit)) {
    return (
      <EmptyState
        title={visit ? 'This visit is signed' : 'No such visit'}
        description={
          visit
            ? "Signed visits don't change. Its record and note are on the patient's page."
            : 'It may have been discarded, or the link may be wrong.'
        }
        action={
          <Button asChild variant="outline">
            <Link to={`${back}#visits`}>Back to the patient</Link>
          </Button>
        }
      />
    );
  }

  const role = user.role === 'doctor' ? 'doctor' : 'nurse';
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="space-y-2">
        <Link
          to={back}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {patient.data.fullName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Visit</h1>
        <p className="text-sm text-muted-foreground">
          Started by {visit.startedByName}.{' '}
          {role === 'doctor'
            ? 'Sign it when the visit is done.'
            : 'Take the intake; the doctor rates the motor exam and signs.'}
        </p>
      </div>
      <VisitWorkspace
        key={visit.id}
        patientId={patientId}
        patientName={patient.data.fullName}
        visit={visit}
        role={role}
        clinicianName={user.displayName}
        now={now}
        onSigned={() => void navigate(`${back}#visits`)}
        onLeave={() => void navigate(back)}
      />
    </div>
  );
}
