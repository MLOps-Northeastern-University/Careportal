import { useId } from 'react';
import { describeDoseTimes } from '../model/doseTimes';
import type { PatientDetail } from '../model/patient';

/** What they take and when, in a few lines for the overview. Changed under Medicines. */
export function MedicinesNow({ patient }: { patient: Pick<PatientDetail, 'prescription'> }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-sm text-muted-foreground">
        Medicines now
      </h3>
      {patient.prescription.length === 0 ? (
        <p className="text-muted-foreground">None yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {patient.prescription.map((medicine) => (
            <li key={medicine.id} className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{medicine.name}</span>
              <span className="text-sm text-muted-foreground">
                {medicine.dose} · {describeDoseTimes(medicine.times)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
