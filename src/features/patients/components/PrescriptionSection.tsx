import { PencilIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { describeDoseTimes } from '../model/doseTimes';
import type { PatientDetail } from '../model/patient';
import { PrescriptionEditor } from './PrescriptionEditor';

interface PrescriptionSectionProps {
  patient: Pick<PatientDetail, 'id' | 'status' | 'prescription'>;
}

/** The patient's medicines and when to take them, with a way to change them. */
export function PrescriptionSection({ patient }: PrescriptionSectionProps) {
  const headingId = useId();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  // Changing medicines after monitoring has ended would only confuse the record.
  const canEdit = patient.status !== 'ended';

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-lg font-semibold tracking-tight">
          Medicines
        </h2>
        {canEdit && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSaved(false);
              setEditing(true);
            }}
          >
            <PencilIcon aria-hidden="true" data-icon="inline-start" />
            Edit medicines
          </Button>
        )}
      </div>

      {patient.prescription.length === 0 ? (
        <p className="text-muted-foreground">
          No medicines yet.{canEdit && ' Add them so the app can remind the patient to take them.'}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {patient.prescription.map((medicine) => (
            <li
              key={medicine.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"
            >
              <span>
                <span className="font-medium">{medicine.name}</span>{' '}
                <span className="text-muted-foreground">{medicine.dose}</span>
              </span>
              <span className="text-sm text-muted-foreground">
                {describeDoseTimes(medicine.times)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p aria-live="polite" className="text-sm text-muted-foreground">
        {saved && "Medicines saved. The patient's app picks them up at its next sync."}
      </p>

      {canEdit && (
        <PrescriptionEditor
          patientId={patient.id}
          prescription={patient.prescription}
          open={editing}
          onOpenChange={setEditing}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      )}
    </section>
  );
}
