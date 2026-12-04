import { useState, type FormEvent } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { userFacingMessage } from '@/lib/errors';
import { useUpdatePatient } from '../api/queries';
import {
  canBeScored,
  parkinsonsChanges,
  parkinsonsDraft,
  type ParkinsonsDraft,
} from '../model/parkinsonsDetails';
import type { PatientDetail } from '../model/patient';
import { ParkinsonsFields } from './ParkinsonsFields';
import { SectionCard } from './SectionCard';

/** The more affected side (needed before the watch's data is scored) and DBS (counts as no until set). */
export function ParkinsonsSection({ patient }: { patient: PatientDetail }) {
  const [draft, setDraft] = useState<ParkinsonsDraft>(() => parkinsonsDraft(patient));
  const [result, setResult] = useState<string | null>(null);
  const update = useUpdatePatient(patient.id);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const changes = parkinsonsChanges(draft, patient);
    if (Object.keys(changes).length === 0) {
      setResult('Nothing has changed.');
      return;
    }
    update.mutate(changes, { onSuccess: () => setResult('Saved.') });
  };

  return (
    <SectionCard
      title="Parkinson's"
      description={
        canBeScored(patient)
          ? "The model uses these to score the watch's data."
          : "The watch's data isn't scored until the side is set. DBS counts as no until it's set."
      }
    >
      <form noValidate onSubmit={submit}>
        <FieldGroup>
          <ParkinsonsFields
            idPrefix="details"
            value={draft}
            onChange={(change) => {
              setResult(null);
              setDraft((d) => ({ ...d, ...change }));
            }}
          />
          {update.isError && (
            <ErrorState title="Couldn't save" message={userFacingMessage(update.error)} />
          )}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? 'Saving…' : 'Save'}
            </Button>
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {result}
            </p>
          </div>
        </FieldGroup>
      </form>
    </SectionCard>
  );
}
