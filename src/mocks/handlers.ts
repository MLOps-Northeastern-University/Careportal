import { patientHandlers } from '@/features/patients/mocks/handlers';
import { systemHandlers } from './systemHandlers';

/**
 * Every fake Backend endpoint. Each feature keeps its own handlers next to its
 * code (src/features/<feature>/mocks) and adds them here.
 */
export const handlers = [...systemHandlers, ...patientHandlers];
