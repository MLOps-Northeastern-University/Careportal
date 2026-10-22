import { ArrowLeftIcon, PanelLeftOpenIcon } from 'lucide-react';
import { Link, Outlet, useMatch } from 'react-router';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PatientList } from '@/features/patients';
import { DueToday } from '@/features/visits';
import { useNow } from '@/hooks/use-now';
import { createPreference, usePreference } from '@/lib/preferences';
import { cn } from '@/lib/utils';

type ListPanel = 'shown' | 'hidden';

/** Whether the list is hidden beside an open patient. Remembered in this browser. */
const listPanel = createPreference<ListPanel>(
  'mednova.patient-list',
  'shown',
  (value): value is ListPanel => value === 'shown' || value === 'hidden',
);

/**
 * The patients area: the list on the left, the open patient on the right.
 * Beside a patient, the list can fold to a slim rail. On phones it shows one at a
 * time: the list, or the patient with a way back.
 */
export function PatientsLayout() {
  // Also on a patient's own sub-pages, like their messages.
  const match = useMatch({ path: '/patients/:patientId', end: false });
  const selectedId = match?.params.patientId;
  const onPatientPage = useMatch('/patients/:patientId') !== null;
  const hidden = usePreference(listPanel) === 'hidden' && selectedId !== undefined;
  const now = useNow();

  return (
    <div
      className={cn(
        'grid gap-6',
        hidden
          ? 'md:grid-cols-[3rem_minmax(0,1fr)]'
          : 'md:grid-cols-[18rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]',
      )}
    >
      {!selectedId && <h1 className="sr-only">Patients</h1>}

      <div className={cn('md:sticky md:top-20 md:self-start', selectedId && 'hidden md:block')}>
        {hidden && <ListRail onShow={() => listPanel.set('shown')} />}
        {/* Kept while hidden, so the search and filter are still there when it opens. */}
        <div hidden={hidden}>
          <PatientList
            selectedId={selectedId}
            onHide={selectedId ? () => listPanel.set('hidden') : undefined}
            pinned={<DueToday now={now} selectedId={selectedId} />}
          />
        </div>
      </div>

      <div className={cn('min-w-0', !selectedId && 'hidden md:block')}>
        {onPatientPage && (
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

function ListRail({ onShow }: { onShow: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border bg-card py-2">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Show patient list" onClick={onShow}>
            <PanelLeftOpenIcon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Show patient list</TooltipContent>
      </Tooltip>
      <span
        aria-hidden="true"
        className="rotate-180 pb-1 text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]"
      >
        Patients
      </span>
    </div>
  );
}
