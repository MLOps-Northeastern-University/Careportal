import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { describeAgeAndSex, type PatientSummary } from '../model/patient';
import { PatientStatusLine } from './PatientStatusLine';

interface PatientListItemProps {
  patient: PatientSummary;
  selected: boolean;
}

/** "Maria Alvarez" → "MA": something to scan for besides the name. */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export function PatientListItem({ patient, selected }: PatientListItemProps) {
  const ageAndSex = describeAgeAndSex(patient);

  return (
    <li>
      <Link
        to={`/patients/${patient.id}`}
        aria-current={selected ? 'page' : undefined}
        className={cn(
          'relative flex items-start gap-3 px-3 py-3 transition-colors hover:bg-muted/70 focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
          selected && 'bg-primary-wash hover:bg-primary-wash',
        )}
      >
        {selected && (
          <span aria-hidden="true" className="absolute inset-y-2 left-0 w-1 rounded-r bg-primary" />
        )}
        <span
          aria-hidden="true"
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold',
            selected ? 'bg-primary text-primary-foreground' : 'bg-muted text-ink-2',
          )}
        >
          {initialsOf(patient.fullName)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate font-medium">{patient.fullName}</span>
            {ageAndSex && (
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {ageAndSex}
              </span>
            )}
          </span>
          <span className="mt-0.5 block">
            <PatientStatusLine patient={patient} />
          </span>
        </span>
      </Link>
    </li>
  );
}
