import { ArchiveIcon, ArchiveRestoreIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { canUse, useSignedInUser } from '@/features/auth';
import { userFacingMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useRestorePatient } from '../api/queries';
import type { PatientDetail } from '../model/patient';
import { DeletePatientDialog } from './DeletePatientDialog';

interface ArchivedBannerProps {
  patient: Pick<PatientDetail, 'id' | 'fullName' | 'archivedAt'>;
  now: Date;
}

/**
 * Says a patient is archived, with a way back for any clinician and, for doctors,
 * a way to delete them for good. Nothing for a patient who isn't archived.
 */
export function ArchivedBanner({ patient, now }: ArchivedBannerProps) {
  const user = useSignedInUser();
  const restore = useRestorePatient(patient.id);
  if (!patient.archivedAt) return null;

  return (
    <div role="status" className="space-y-2 rounded-xl border bg-muted/60 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2.5 text-sm">
          <ArchiveIcon aria-hidden="true" className="size-4 text-muted-foreground" />
          <span>
            <span className="font-medium">Archived {formatDate(patient.archivedAt, now)}</span>
            <span className="text-muted-foreground">
              {' '}
              · not in the patient list or notifications. Records are kept.
            </span>
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {/* Restoring is for the care team; deleting for good, for doctors. */}
          {canUse(user, 'patients') && (
            <Button
              size="sm"
              variant="outline"
              disabled={restore.isPending}
              onClick={() => restore.mutate()}
            >
              <ArchiveRestoreIcon aria-hidden="true" data-icon="inline-start" />
              {restore.isPending ? 'Restoring…' : 'Restore'}
            </Button>
          )}
          {user.role === 'doctor' && <DeletePatientDialog patient={patient} />}
        </div>
      </div>
      {restore.isError && (
        <p role="alert" className="text-sm text-destructive">
          {userFacingMessage(restore.error)}
        </p>
      )}
    </div>
  );
}
