import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AlertSource } from '../model/ops';
import {
  acknowledgeAlert,
  getMetrics,
  getScoring,
  getStatus,
  listAlerts,
  listDriftReports,
  listReleases,
} from './opsApi';

/** How often the page refreshes what can change while it's open: the status and the alerts. */
export const OPS_REFRESH_MS = 60_000;

export const opsKeys = {
  all: ['admin', 'ops'] as const,
  status: () => [...opsKeys.all, 'status'] as const,
  metrics: (nights: number) => [...opsKeys.all, 'metrics', nights] as const,
  scoring: (hours: number) => [...opsKeys.all, 'scoring', hours] as const,
  alerts: (filter: { state?: string; source?: string }) =>
    [...opsKeys.all, 'alerts', filter] as const,
  releases: () => [...opsKeys.all, 'releases'] as const,
  driftReports: () => [...opsKeys.all, 'drift-reports'] as const,
};

export function useOpsStatus() {
  return useQuery({
    queryKey: opsKeys.status(),
    queryFn: ({ signal }) => getStatus(signal),
    refetchInterval: OPS_REFRESH_MS,
  });
}

export function useOpsMetrics(nights: number) {
  return useQuery({
    queryKey: opsKeys.metrics(nights),
    queryFn: ({ signal }) => getMetrics(nights, signal),
    placeholderData: keepPreviousData,
  });
}

export function useOpsScoring(hours = 48) {
  return useQuery({
    queryKey: opsKeys.scoring(hours),
    queryFn: ({ signal }) => getScoring(hours, signal),
    refetchInterval: OPS_REFRESH_MS,
  });
}

export function useSystemAlerts(filter: { state?: 'open' | 'closed'; source?: AlertSource } = {}) {
  return useQuery({
    queryKey: opsKeys.alerts(filter),
    queryFn: ({ signal }) => listAlerts(filter, signal),
    refetchInterval: OPS_REFRESH_MS,
    placeholderData: keepPreviousData,
  });
}

/** Open alerts, for the sidebar's count. */
export function useOpenAlertCount() {
  const { data } = useOpsStatus();
  return data?.alerts.open ?? 0;
}

export function useAcknowledgeAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => acknowledgeAlert(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: opsKeys.all });
      // The acknowledgement is in the audit log.
      await queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] });
    },
  });
}

export function useReleases() {
  return useQuery({ queryKey: opsKeys.releases(), queryFn: ({ signal }) => listReleases(signal) });
}

export function useDriftReports() {
  return useQuery({
    queryKey: opsKeys.driftReports(),
    queryFn: ({ signal }) => listDriftReports(signal),
  });
}
