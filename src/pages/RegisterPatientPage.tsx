import { ArrowLeftIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { DischargeSheet, RegisterPatientForm, type EnrollmentCode } from '@/features/patients';
import { useDocumentTitle } from '@/hooks/use-document-title';

interface Registered {
  code: EnrollmentCode;
  patientName: string;
}

/** Register a patient at discharge, then show their one-time code to print. */
export function RegisterPatientPage() {
  useDocumentTitle('Register patient · MedNova');
  const navigate = useNavigate();
  // Held only in this page's state: leaving the page drops the code for good.
  const [registered, setRegistered] = useState<Registered | null>(null);

  if (registered) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <PageHeader title="Discharge sheet" />
        <DischargeSheet
          code={registered.code}
          patientName={registered.patientName}
          actions={
            <>
              <Button asChild variant="outline">
                <Link to={`/patients/${registered.code.patientId}`}>Open patient</Link>
              </Button>
              <Button variant="ghost" onClick={() => setRegistered(null)}>
                Register another
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <Link
        to="/patients"
        className="-mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon aria-hidden="true" className="size-4" />
        Patients
      </Link>
      <PageHeader
        title="Register patient"
        description="At discharge. They get a one-time code to enroll in the CareLoop app."
      />
      <RegisterPatientForm
        onRegistered={(code, patientName) => setRegistered({ code, patientName })}
        onCancel={() => void navigate('/patients')}
      />
    </div>
  );
}
