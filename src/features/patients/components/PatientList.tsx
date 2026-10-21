import { PlusIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { userFacingMessage } from '@/lib/errors';
import { usePatientList } from '../api/queries';
import { visiblePatients, type PatientFilterId } from '../model/list';
import { PatientFilters } from './PatientFilters';
import { PatientListItem } from './PatientListItem';

const SEARCH_DELAY_MS = 300;

interface PatientListProps {
  /** The patient open on the right, highlighted in the list. */
  selectedId?: string;
}

/** The patient list: search, filter chips, and every patient with their main flag. */
export function PatientList({ selectedId }: PatientListProps) {
  const headingId = useId();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PatientFilterId>('all');
  const debouncedSearch = useDebouncedValue(search, SEARCH_DELAY_MS);

  const { data, error, isPending, isError, isFetching, refetch } = usePatientList({
    search: debouncedSearch,
  });
  const patients = useMemo(
    () => (data ? visiblePatients(data.patients, filter) : []),
    [data, filter],
  );

  const isFiltered = search.trim() !== '' || filter !== 'all';
  const clearFilters = () => {
    setSearch('');
    setFilter('all');
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Patients{' '}
          {data && <span className="font-normal text-muted-foreground">({patients.length})</span>}
        </h2>
        <Button asChild size="sm" variant="outline">
          <Link to="/patients/new">
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            Register patient
          </Link>
        </Button>
      </div>

      <PatientFilters
        filter={filter}
        onFilterChange={setFilter}
        search={search}
        onSearchChange={setSearch}
      />

      {isPending && <PatientListSkeleton />}

      {isError && !data && (
        <ErrorState
          title="Couldn't load patients"
          message={userFacingMessage(error)}
          onRetry={() => void refetch()}
        />
      )}

      {data && (
        <>
          {/* Announces the result count to screen readers as filters change. */}
          <p className="sr-only" aria-live="polite">
            {patients.length === 1 ? '1 patient shown' : `${patients.length} patients shown`}
          </p>

          {patients.length === 0 ? (
            isFiltered ? (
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
                title="No patients yet"
                description="Register a patient at discharge to start monitoring them."
                action={
                  <Button asChild size="sm">
                    <Link to="/patients/new">Register patient</Link>
                  </Button>
                }
              />
            )
          ) : (
            <ul className="space-y-1">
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
            <p className="text-sm text-muted-foreground">
              Showing {data.patients.length} of {data.total} patients. Search by name to find
              others.
            </p>
          )}
          {isFetching && <p className="text-xs text-muted-foreground">Updating…</p>}
        </>
      )}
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
