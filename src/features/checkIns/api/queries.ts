import { useQuery } from '@tanstack/react-query';
import { config } from '@/config';
import { getAnsweredCheckIns } from './checkInsApi';

/** Check-ins arrive as patients answer them: anything older than this is asked for again. */
const CHECK_INS_STALE_MS = 60_000;

/** How many the notifications list. */
export const NOTIFICATIONS_LIMIT = 30;

export const checkInKeys = {
  all: ['check-ins'] as const,
  recent: () => [...checkInKeys.all, 'recent'] as const,
  patient: (patientId: string) => [...checkInKeys.all, 'patient', patientId] as const,
};

/** Every patient's newest check-ins, for the notifications: asked for again as the live data is. */
export function useRecentCheckIns(enabled = true) {
  return useQuery({
    queryKey: checkInKeys.recent(),
    queryFn: ({ signal }) => getAnsweredCheckIns({ limit: NOTIFICATIONS_LIMIT }, signal),
    staleTime: CHECK_INS_STALE_MS,
    refetchInterval: config.liveRefreshMs,
    enabled,
  });
}

/** One patient's check-ins, newest first. */
export function usePatientCheckIns(patientId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: checkInKeys.patient(patientId),
    queryFn: ({ signal }) => getAnsweredCheckIns({ patientId, limit: 100 }, signal),
    staleTime: CHECK_INS_STALE_MS,
    refetchInterval: config.liveRefreshMs,
  });
}
