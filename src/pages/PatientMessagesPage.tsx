import { ArrowLeftIcon } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { Conversation } from '@/features/messages';
import { usePatient } from '@/features/patients';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';

/** The conversation with one patient, beside the patient list. */
export function PatientMessagesPage() {
  const { patientId = '' } = useParams();
  // No name in the title: titles end up in browser history.
  useDocumentTitle('Messages · MedNova');
  const now = useNow();
  const { data: patient, error, isPending, refetch } = usePatient(patientId);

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
    // Beside the patient list, so it starts by the list like the patient's page.
    <div className="w-full space-y-5">
      <div className="space-y-1.5">
        <Link
          to={`/patients/${patient.id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {patient.fullName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
      </div>
      {/* Keyed by patient, so a half-written reply never carries over to someone else. */}
      <Conversation
        key={patient.id}
        patientId={patient.id}
        patientName={patient.fullName}
        now={now}
      />
    </div>
  );
}
