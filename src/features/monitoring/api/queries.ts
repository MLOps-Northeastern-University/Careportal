import { config } from '@/config';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  getDoseResponse,
  getMonitoringDay,
  getMonitoringSummary,
  getMonitoringTrend,
} from './monitoringApi';

// Watch data syncs every few minutes, so anything older than this is refreshed when seen again.
const MONITORING_STALE_MS = 2 * 60_000;

/** Cache keys for monitoring data. Invalidating monitoringKeys.patient(id) refreshes all of it. */
export const monitoringKeys = {
  all: ['monitoring'] as const,
  patient: (patientId: string) => [...monitoringKeys.all, patientId] as const,
  summary: (patientId: string) => [...monitoringKeys.patient(patientId), 'summary'] as const,
  day: (patientId: string, day: string) =>
    [...monitoringKeys.patient(patientId), 'day', day] as const,
  trend: (patientId: string) => [...monitoringKeys.patient(patientId), 'trend'] as const,
  doseResponse: (patientId: string) =>
    [...monitoringKeys.patient(patientId), 'dose-response'] as const,
};

export function useMonitoringSummary(patientId: string, enabled = true) {
  return useQuery({
    queryKey: monitoringKeys.summary(patientId),
    queryFn: ({ signal }) => getMonitoringSummary(patientId, signal),
    staleTime: MONITORING_STALE_MS,
    refetchInterval: config.liveRefreshMs,
    enabled,
  });
}

/** One day's timeline. While another day loads, the previous one stays on screen. */
export function useMonitoringDay(patientId: string, day: string | null) {
  return useQuery({
    queryKey: monitoringKeys.day(patientId, day ?? ''),
    queryFn: ({ signal }) => getMonitoringDay(patientId, day ?? '', signal),
    staleTime: MONITORING_STALE_MS,
    enabled: day !== null,
    placeholderData: keepPreviousData,
    refetchInterval: config.liveRefreshMs,
  });
}

export function useMonitoringTrend(patientId: string) {
  return useQuery({
    queryKey: monitoringKeys.trend(patientId),
    queryFn: ({ signal }) => getMonitoringTrend(patientId, undefined, signal),
    staleTime: MONITORING_STALE_MS,
  });
}

export function useDoseResponse(patientId: string) {
  return useQuery({
    queryKey: monitoringKeys.doseResponse(patientId),
    queryFn: ({ signal }) => getDoseResponse(patientId, undefined, signal),
    staleTime: MONITORING_STALE_MS,
  });
}
