import { ArrowLeftIcon } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DetailsSection,
  EndMonitoringSection,
  ParkinsonsSection,
  PrescriptionSection,
  usePatient,
  WatchAndAlertsSection,
} from '@/features/patients';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { useNow } from '@/hooks/use-now';
import { userFacingMessage } from '@/lib/errors';

/** Everything the care team can change about one patient's monitoring. */
export function CarePlanPage() {
  const { patientId = '' } = useParams();
  useDocumentTitle('Care plan · MedNova');
  const now = useNow();
  const navigate = useNavigate();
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
    <div className="w-full max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          to={`/patients/${patient.id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {patient.fullName}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Care plan</h1>
      </div>

      {/* Keyed by patient, so nothing typed for one carries over to the next. */}
      <div key={patient.id} className="space-y-6">
        <DetailsSection patient={patient} now={now} />
        <ParkinsonsSection patient={patient} />
        {patient.status !== 'pending' && <WatchAndAlertsSection patientId={patient.id} now={now} />}
        <section className="rounded-xl border p-5">
          <PrescriptionSection patient={patient} />
        </section>
        {patient.status === 'active' && (
          <EndMonitoringSection
            patientId={patient.id}
            patientName={patient.fullName}
            onEnded={() => void navigate(`/patients/${patient.id}`)}
          />
        )}
      </div>
    </div>
  );
}
