import type { ProposedSchemas } from '@/api/schemas';
import { fakeClinic } from '@/mocks/fakeClinic';

/*
 * The fake Backend's care plans: watch wrist and alert thresholds per patient.
 * The thresholds are the clinic's defaults until someone changes them.
 */

type StoredPlan = Omit<ProposedSchemas['CarePlan'], 'alert_thresholds' | 'uses_clinic_defaults'> & {
  /** Null while the patient follows the clinic's defaults. */
  alert_thresholds: ProposedSchemas['AlertThresholds'] | null;
};

const NURSE = 'Nina Patel';

/** The wrist each enrolled seed patient wears the watch on, set at enrollment. */
function seed(): Map<string, StoredPlan> {
  const wrist = (watch_wrist: 'left' | 'right'): StoredPlan => ({
    watch_wrist,
    alert_thresholds: null,
    updated_at: '2026-09-15T12:00:00Z',
    updated_by: NURSE,
  });
  return new Map([
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01', wrist('right')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02', wrist('left')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03', wrist('right')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04', wrist('left')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e05', wrist('right')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e06', wrist('left')],
    ['7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09', wrist('left')],
  ]);
}

let plans = seed();

export const fakeCarePlans = {
  /** The plan as GET .../care-plan returns it. */
  get(patientId: string): ProposedSchemas['CarePlan'] {
    const stored = plans.get(patientId);
    const own = stored?.alert_thresholds ?? null;
    return {
      watch_wrist: stored?.watch_wrist ?? null,
      alert_thresholds: own ?? fakeClinic.get().default_alert_thresholds,
      uses_clinic_defaults: own === null,
      updated_at: stored?.updated_at ?? null,
      updated_by: stored?.updated_by ?? null,
    };
  },

  replace(
    patientId: string,
    update: ProposedSchemas['CarePlanUpdate'],
    by: string,
  ): ProposedSchemas['CarePlan'] {
    plans.set(patientId, { ...update, updated_at: new Date().toISOString(), updated_by: by });
    return fakeCarePlans.get(patientId);
  },

  reset(): void {
    plans = seed();
  },
};
