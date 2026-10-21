import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { describeAgeAndSex, type PatientSummary } from '../model/patient';
import { PatientStatusLine } from './PatientStatusLine';

interface PatientListItemProps {
  patient: PatientSummary;
  selected: boolean;
}

export function PatientListItem({ patient, selected }: PatientListItemProps) {
  const ageAndSex = describeAgeAndSex(patient);

  return (
    <li>
      <Link
        to={`/patients/${patient.id}`}
        aria-current={selected ? 'page' : undefined}
        className={cn(
          'block rounded-lg border-l-2 border-transparent px-3 py-2.5 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
          selected && 'border-primary bg-muted',
        )}
      >
        <span className="block font-medium">{patient.fullName}</span>
        {ageAndSex && <span className="block text-sm text-muted-foreground">{ageAndSex}</span>}
        <span className="mt-1 block">
          <PatientStatusLine patient={patient} />
        </span>
      </Link>
    </li>
  );
}
