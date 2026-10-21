import { messageHandlers, resetMessageData } from '@/features/messages/mocks/handlers';
import { monitoringHandlers } from '@/features/monitoring/mocks/handlers';
import { patientHandlers, resetPatientData } from '@/features/patients/mocks/handlers';
import { fakeAccountsDb } from './fakeAccounts';
import { fakeClinic } from './fakeClinic';
import { systemHandlers } from './systemHandlers';

/**
 * Every fake Backend endpoint. Each feature keeps its own handlers next to its
 * code (src/features/<feature>/mocks) and adds them here.
 */
export const handlers = [
  ...systemHandlers,
  ...patientHandlers,
  ...monitoringHandlers,
  ...messageHandlers,
];

/** Puts every feature's fake data back to its starting state. */
export function resetFakeData() {
  resetPatientData();
  resetMessageData();
  fakeAccountsDb.reset();
  fakeClinic.reset();
}
