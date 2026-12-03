import { createPreference } from '@/lib/preferences';

type RawState = 'shown' | 'hidden';

/** Whether the raw movement is shown on the patient page. Hidden at first; remembered in this browser. */
export const rawMovementState = createPreference<RawState>(
  'mednova.rawMovement',
  'hidden',
  (value): value is RawState => value === 'shown' || value === 'hidden',
);
