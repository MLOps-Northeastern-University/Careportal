import { ClipboardPlusIcon, MessageSquareIcon, SlidersHorizontalIcon } from 'lucide-react';
import { useEffect, useId } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { ApiError } from '@/api/errors';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  MedicinesNow,
  PatientFacts,
  PatientHeader,
  PrescriptionSection,
  usePatient,
  type PatientDetail,
} from '@/features/patients';
import { useSignedInUser } from '@/features/auth';
import { MonitoringSection, MonitoringSnapshot, WatchBadges } from '@/features/monitoring';
import { LastVisitSummary, NotesSection, VisitsSection } from '@/features/visits';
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
  const overviewId = useId();
  const user = useSignedInUser();
  const { hash } = useLocation();
  // Patients who haven't enrolled have no watch yet, so there's nothing to ask for.
  const enrolled = patient.status !== 'pending';

  // Arriving at #visits or #notes (e.g. after recording a visit), go to that section.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' });
  }, [hash]);

  return (
    <article aria-labelledby={headingId} className="space-y-6">
      <PatientHeader
        patient={patient}
        now={now}
        headingId={headingId}
        actions={
          <>
            {user.role === 'doctor' && (
              <Button asChild>
                <Link to={`/patients/${patient.id}/visits/new`}>
                  <ClipboardPlusIcon aria-hidden="true" data-icon="inline-start" />
                  Record visit
                </Link>
              </Button>
            )}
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
      <nav aria-label="On this page" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {[
          ['overview', 'Overview'],
          ...(enrolled ? [['monitoring', 'Monitoring']] : []),
          ['visits', 'Visits'],
          ['notes', 'Notes'],
          ['medicines', 'Medicines'],
        ].map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className="rounded-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {label}
          </a>
        ))}
      </nav>
      {/* What a clinician reads before seeing them: the brief. The detail follows. */}
      <section
        id="overview"
        aria-labelledby={overviewId}
        className="scroll-mt-6 rounded-xl border bg-card"
      >
        <h2 id={overviewId} className="px-5 pt-5 text-lg font-semibold tracking-tight">
          Overview
        </h2>
        <div className="divide-y">
          <div className="p-5">
            <PatientFacts patient={patient} now={now} />
          </div>
          <div className="grid gap-8 p-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            {enrolled ? (
              <MonitoringSnapshot patientId={patient.id} />
            ) : (
              <p className="text-muted-foreground">
                Watch data starts once they enroll with their code.
              </p>
            )}
            <MedicinesNow patient={patient} />
          </div>
          <div className="p-5">
            <LastVisitSummary patientId={patient.id} now={now} />
          </div>
        </div>
      </section>
      {enrolled && (
        <>
          <div id="monitoring" className="scroll-mt-6">
            <MonitoringSection patientId={patient.id} now={now} />
          </div>
          <Separator />
        </>
      )}
      <VisitsSection patientId={patient.id} now={now} />
      <Separator />
      <NotesSection patientId={patient.id} now={now} />
      <Separator />
      <div id="medicines" className="scroll-mt-6">
        <PrescriptionSection patient={patient} />
      </div>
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
