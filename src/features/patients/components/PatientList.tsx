import { PanelLeftCloseIcon, PlusIcon } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { usePatientList } from '../api/queries';
import { filterCounts, showsArchived, visiblePatients, type PatientFilterId } from '../model/list';
import { PatientFilters } from './PatientFilters';
import { PatientListItem } from './PatientListItem';

const SEARCH_DELAY_MS = 300;

interface PatientListProps {
  /** The patient open on the right, highlighted in the list. */
  selectedId?: string;
  /** Collapses the list to give the patient more room. Without it, the list stays. */
  onHide?: () => void;
  /** Shown above everyone, such as who is due today. Hidden while searching or filtering. */
  pinned?: ReactNode;
}

/** The patient list: search, filter chips, and every patient with their main flag. */
export function PatientList({ selectedId, onHide, pinned }: PatientListProps) {
  const headingId = useId();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PatientFilterId>('all');
  const debouncedSearch = useDebouncedValue(search, SEARCH_DELAY_MS);

  // Archived patients come from a list of their own, fetched once that chip is chosen.
  const archived = showsArchived(filter);
  const mainList = usePatientList({ search: debouncedSearch });
  const archivedList = usePatientList(
    { search: debouncedSearch, archived: true },
    { enabled: archived },
  );
  const { data, error, isPending, isError, isFetching, refetch } = archived
    ? archivedList
    : mainList;
  const patients = useMemo(
    () => (data ? visiblePatients(data.patients, filter) : []),
    [data, filter],
  );
  const mainPatients = mainList.data?.patients;
  const counts = useMemo(
    () => (mainPatients ? filterCounts(mainPatients) : undefined),
    [mainPatients],
  );

  const isFiltered = search.trim() !== '' || filter !== 'all';
  const clearFilters = () => {
    setSearch('');
    setFilter('all');
  };

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col overflow-hidden rounded-xl border bg-card md:h-[calc(100svh-6.5rem)]"
    >
      <div className="space-y-3 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            Patients{' '}
            {data && <span className="font-normal text-muted-foreground">({patients.length})</span>}
          </h2>
          <div className="flex items-center gap-1">
            <Button asChild size="sm" variant="outline">
              <Link to="/patients/new" aria-label="Register patient">
                <PlusIcon aria-hidden="true" data-icon="inline-start" />
                Register
              </Link>
            </Button>
            {onHide && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Hide patient list"
                    className="hidden md:inline-flex"
                    onClick={onHide}
                  >
                    <PanelLeftCloseIcon aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Hide patient list</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>

        <PatientFilters
          filter={filter}
          onFilterChange={setFilter}
          search={search}
          onSearchChange={setSearch}
          counts={counts}
        />
      </div>

      {/* The panel is the height of the window beside a patient, however few are listed;
          the list scrolls inside it. */}
      <div className="min-h-0 flex-1 [scrollbar-width:thin] overflow-y-auto">
        {!isFiltered && pinned}
        {isPending && <PatientListSkeleton />}

        {isError && !data && (
          <div className="p-3">
            <ErrorState
              title="Couldn't load patients"
              error={error}
              onRetry={() => void refetch()}
            />
          </div>
        )}

        {data && (
          <>
            {/* Announces the result count to screen readers as filters change. */}
            <p className="sr-only" aria-live="polite">
              {patients.length === 1 ? '1 patient shown' : `${patients.length} patients shown`}
            </p>

            {patients.length === 0 ? (
              <div className="p-3">
                {archived && search.trim() === '' ? (
                  <EmptyState
                    nothingYet
                    title="No archived patients"
                    description="Patients you archive are listed here, and can be restored."
                  />
                ) : isFiltered ? (
                  <EmptyState
                    title="No patients match"
                    description="Try a different name or filter."
                    action={
                      <Button variant="outline" size="sm" onClick={clearFilters}>
                        Clear search and filters
                      </Button>
                    }
                  />
                ) : (
                  <EmptyState
                    nothingYet
                    title="No patients yet"
                    description="Register a patient at discharge to start monitoring them."
                    action={
                      <Button asChild size="sm">
                        <Link to="/patients/new">Register patient</Link>
                      </Button>
                    }
                  />
                )}
              </div>
            ) : (
              <ul
                aria-label={archived ? 'Archived patients' : 'Patients, most urgent first'}
                className="divide-y"
              >
                {patients.map((patient) => (
                  <PatientListItem
                    key={patient.id}
                    patient={patient}
                    selected={patient.id === selectedId}
                  />
                ))}
              </ul>
            )}

            {data.total > data.patients.length && (
              <p className="border-t px-3 py-2.5 text-sm text-muted-foreground">
                Showing {data.patients.length} of {data.total} patients. Search by name to find
                others.
              </p>
            )}
            {isFetching && <p className="px-3 py-2 text-xs text-muted-foreground">Updating…</p>}
          </>
        )}
      </div>
    </section>
  );
}

function PatientListSkeleton() {
  return (
    <div role="status" aria-label="Loading patients" className="space-y-3">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="space-y-2 px-3 py-2.5">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      ))}
    </div>
  );
}
