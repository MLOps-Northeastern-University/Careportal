import { ArrowLeftIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSignedInUser } from '@/features/auth';
import { usePatient } from '@/features/patients';
import { RecordVisitForm } from '@/features/visits';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';

/** Record a visit for one patient. Doctors only; the Backend checks too. */
export function RecordVisitPage() {
  const { patientId = '' } = useParams();
  useDocumentTitle('Record visit · MedNova');
  const user = useSignedInUser();
  const now = useNow();
  const navigate = useNavigate();
  const { data: patient, error, isPending, refetch } = usePatient(patientId);
  const back = `/patients/${patientId}`;

  if (user.role !== 'doctor') {
    return (
      <EmptyState
        title="Doctors record visits"
        description="Clinical ratings are recorded by the patient's doctor. You can add a note on the patient's page."
        action={
          <Button asChild variant="outline">
            <Link to={back}>Back to the patient</Link>
          </Button>
        }
      />
    );
  }
  if (isPending) return <Skeleton className="h-8 w-64" />;
  if (!patient) {
    return (
      <ErrorState
        title="Couldn't load this patient"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div className="space-y-2">
        <Link
          to={back}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {patient.fullName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Record visit</h1>
      </div>
      <RecordVisitForm
        key={patient.id}
        patientId={patient.id}
        patientName={patient.fullName}
        clinicianName={user.displayName}
        now={now}
        onSaved={() => void navigate(`${back}#visits`)}
        onCancel={() => void navigate(back)}
      />
    </div>
  );
}
