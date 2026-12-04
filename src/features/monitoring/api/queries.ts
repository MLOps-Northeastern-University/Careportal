import { config } from '@/config';
import { keepPreviousData, useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { MonitoringDay } from '../model/monitoring';
import {
  getDoseResponse,
  getMonitoringDay,
  getMonitoringSummary,
  getMonitoringTrend,
  getRawMovement,
} from './monitoringApi';

// Watch data syncs every few minutes, so anything older than this is refreshed when seen again.
const MONITORING_STALE_MS = 2 * 60_000;
// In Live mode the watch sends a chunk a minute and each is scored at once: refresh often.
export const LIVE_REFRESH_MS = 15_000;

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
  raw: (patientId: string, minutes: number) =>
    [...monitoringKeys.patient(patientId), 'raw', minutes] as const,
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

/**
 * One day's timeline. While another day loads, the previous one stays on screen. Live
 * (the patient's Live mode) refreshes it every LIVE_REFRESH_MS instead.
 */
export function useMonitoringDay(patientId: string, day: string | null, live = false) {
  return useQuery({
    queryKey: monitoringKeys.day(patientId, day ?? ''),
    queryFn: ({ signal }) => getMonitoringDay(patientId, day ?? '', signal),
    staleTime: live ? LIVE_REFRESH_MS : MONITORING_STALE_MS,
    enabled: day !== null,
    placeholderData: keepPreviousData,
    refetchInterval: live ? LIVE_REFRESH_MS : config.liveRefreshMs,
  });
}

/** Several days, loaded together, and how far they've got. */
export interface MonitoringDays {
  /** The days loaded so far, in the order asked for. */
  days: MonitoringDay[];
  /** No day loaded yet. */
  isPending: boolean;
  /** Any day still loading. */
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
}

function combineDays(results: UseQueryResult<MonitoringDay>[]): MonitoringDays {
  return {
    days: results.flatMap((r) => (r.data ? [r.data] : [])),
    isPending: results.length > 0 && results.every((r) => r.isPending),
    isFetching: results.some((r) => r.isFetching),
    error: results.find((r) => r.error)?.error ?? null,
    refetch: () => results.forEach((r) => void r.refetch()),
  };
}

/**
 * The timeline's days, each cached on its own (as useMonitoringDay). `liveDay`, today in Live
 * mode, is refreshed every LIVE_REFRESH_MS; the others as usual.
 */
export function useMonitoringDays(
  patientId: string,
  days: readonly string[],
  liveDay: string | null = null,
): MonitoringDays {
  return useQueries({
    queries: days.map((day) => ({
      queryKey: monitoringKeys.day(patientId, day),
      queryFn: ({ signal }: { signal: AbortSignal }) => getMonitoringDay(patientId, day, signal),
      staleTime: day === liveDay ? LIVE_REFRESH_MS : MONITORING_STALE_MS,
      refetchInterval: day === liveDay ? LIVE_REFRESH_MS : config.liveRefreshMs,
    })),
    combine: combineDays,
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

/** How often the raw view asks again while it is live: chunks land every few seconds when streaming. */
export const RAW_REFRESH_MS = 5_000;

/** Windows over two hours change slowly and cost the server more, so they ask again once a minute. */
export const RAW_REFRESH_LONG_MS = 60_000;

/** The newest raw movement. `live` asks again every few seconds; off, it keeps what is on screen. */
export function useRawMovement(patientId: string, minutes: number, live: boolean) {
  return useQuery({
    queryKey: monitoringKeys.raw(patientId, minutes),
    queryFn: ({ signal }) => getRawMovement(patientId, minutes, signal),
    staleTime: 0,
    placeholderData: keepPreviousData,
    refetchInterval: live ? (minutes > 120 ? RAW_REFRESH_LONG_MS : RAW_REFRESH_MS) : false,
  });
}
