import type { BackendSchemas } from '@/api/schemas';
import type { FakeAccount } from './fakeAccounts';

/*
 * The fake audit log: who viewed or changed what. The fake endpoints add to it as
 * they're used, like the Backend would. Only IDs, never patient names or
 * clinical data, so admins can read it.
 */

type Entry = BackendSchemas['AuditEntry'];
type Action = BackendSchemas['AuditEntry']['action'];

const HOUR_MS = 60 * 60 * 1000;
const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';

function seed(now: Date): Entry[] {
  const nurse = { actor_email: 'nurse@mednova-hospital.org', actor_name: 'Nina Patel' };
  const doctor = { actor_email: 'doctor@mednova-hospital.org', actor_name: 'Dr Elena Ruiz' };
  const admin = { actor_email: 'admin@mednova-hospital.org', actor_name: 'Alex Morgan' };
  let n = 0;
  const entry = (
    hoursAgo: number,
    who: typeof nurse,
    action: Action,
    patient_id: string | null = null,
    detail: string | null = null,
  ): Entry => ({
    id: `c3000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    at: new Date(now.getTime() - hoursAgo * HOUR_MS).toISOString(),
    ...who,
    action,
    patient_id,
    detail,
  });

  // Newest first, as the endpoint returns them.
  return [
    entry(2, nurse, 'patient.viewed', MARIA),
    entry(2.2, nurse, 'signed_in'),
    entry(5, doctor, 'patient.viewed', DANIEL),
    entry(5.1, doctor, 'signed_in'),
    entry(20, nurse, 'patient.registered', GEORGE),
    entry(23, nurse, 'check_in.requested', HELEN),
    entry(23.2, nurse, 'patient.viewed', HELEN),
    entry(26, admin, 'model.rollout', null, 'tremor_estimator 3.3.0 at 10%'),
    entry(27, admin, 'signed_in'),
    entry(48, nurse, 'message.sent', MARIA),
    entry(48.3, nurse, 'patient.viewed', MARIA),
    entry(50, doctor, 'prescription.replaced', DANIEL, '2 medicines'),
    entry(50.2, doctor, 'patient.viewed', DANIEL),
    entry(72, admin, 'staff.invited', null, 'newstaff@mednova-hospital.org, no role yet'),
    entry(96, admin, 'staff.updated', null, 'former@mednova-hospital.org: turned off'),
    entry(120, admin, 'settings.replaced', null, 'Default monitoring days: 30'),
  ];
}

let entries = seed(new Date());

export const fakeAudit = {
  /** Newest first. */
  all(): readonly Entry[] {
    return entries;
  },

  record(
    actor: Pick<FakeAccount, 'email' | 'displayName'>,
    action: Action,
    { patientId = null, detail = null }: { patientId?: string | null; detail?: string | null } = {},
  ): void {
    entries = [
      {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        actor_email: actor.email,
        actor_name: actor.displayName,
        action,
        patient_id: patientId,
        detail,
      },
      ...entries,
    ];
  },

  reset(): void {
    entries = seed(new Date());
  },
};
