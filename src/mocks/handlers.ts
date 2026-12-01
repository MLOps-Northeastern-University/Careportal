import { adminHandlers, resetAdminData } from '@/features/admin/mocks/handlers';
import { appointmentHandlers, resetAppointmentData } from '@/features/appointments/mocks/handlers';
import { assistantHandlers } from '@/features/assistant/mocks/handlers';
import { messageHandlers, resetMessageData } from '@/features/messages/mocks/handlers';
import { monitoringHandlers } from '@/features/monitoring/mocks/handlers';
import { opsHandlers, resetOpsData } from '@/features/ops/mocks/handlers';
import { resetVisitData, visitHandlers } from '@/features/visits/mocks/handlers';
import { patientHandlers, resetPatientData } from '@/features/patients/mocks/handlers';
import { fakeAccountsDb } from './fakeAccounts';
import { fakeAudit } from './fakeAudit';
import { fakeClinic } from './fakeClinic';
import { notFakedHandlers } from './notFakedHandlers';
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
  ...appointmentHandlers,
  ...adminHandlers,
  ...opsHandlers,
  ...visitHandlers,
  ...assistantHandlers,
  ...notFakedHandlers,
];

/** Puts every feature's fake data back to its starting state. */
export function resetFakeData() {
  resetPatientData();
  resetMessageData();
  resetAppointmentData();
  resetAdminData();
  resetOpsData();
  resetVisitData();
  fakeAccountsDb.reset();
  fakeClinic.reset();
  fakeAudit.reset();
}
