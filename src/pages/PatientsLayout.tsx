import { ArrowLeftIcon } from 'lucide-react';
import { Link, Outlet, useMatch } from 'react-router';
import { PatientList } from '@/features/patients';
import { cn } from '@/lib/utils';

/**
 * The patients area: the list on the left, the open patient on the right.
 * On phones it shows one at a time: the list, or the patient with a way back.
 */
export function PatientsLayout() {
  // Also on a patient's own sub-pages, like their messages.
  const match = useMatch({ path: '/patients/:patientId', end: false });
  const selectedId = match?.params.patientId;

  return (
    <div className="grid gap-6 md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
      {!selectedId && <h1 className="sr-only">Patients</h1>}

      <div className={cn(selectedId && 'hidden md:block')}>
        <PatientList selectedId={selectedId} />
      </div>

      <div className={cn('min-w-0', !selectedId && 'hidden md:block')}>
        {selectedId && (
          <Link
            to="/patients"
            className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground md:hidden"
          >
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            All patients
          </Link>
        )}
        <Outlet />
      </div>
    </div>
  );
}
