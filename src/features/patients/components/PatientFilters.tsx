import { SearchIcon } from 'lucide-react';
import { useId } from 'react';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { isPatientFilterId, PATIENT_FILTERS, type PatientFilterId } from '../model/list';

interface PatientFiltersProps {
  filter: PatientFilterId;
  onFilterChange: (filter: PatientFilterId) => void;
  search: string;
  onSearchChange: (search: string) => void;
  /** How many patients each chip would show, beside its label. */
  counts?: Partial<Record<PatientFilterId, number>>;
}

/** The search box and filter chips above the patient list. Holds no state of its own. */
export function PatientFilters({
  filter,
  onFilterChange,
  search,
  onSearchChange,
  counts,
}: PatientFiltersProps) {
  const searchId = useId();

  return (
    <div className="space-y-3">
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search patients by name
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={searchId}
          type="search"
          placeholder="Search patients"
          autoComplete="off"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          className="pl-8"
        />
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-label="Filter patients"
        // Wraps onto a second row in the narrow list, so every filter (Archived last) stays in view.
        className="w-full flex-wrap"
        value={filter}
        // Clicking the active chip would clear the selection. Ignore that, so one is always active.
        onValueChange={(value) => {
          if (isPatientFilterId(value)) onFilterChange(value);
        }}
      >
        {PATIENT_FILTERS.map(({ id, label }) => (
          <ToggleGroupItem key={id} value={id} className="gap-1.5">
            {label}
            {counts?.[id] !== undefined && (
              // The list announces how many are shown, so the count is for the eye only.
              <span aria-hidden="true" className="text-xs text-muted-foreground tabular-nums">
                {counts[id]}
              </span>
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}
