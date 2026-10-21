import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuditQuery,
  ClinicSettingsUpdate,
  ModelStatus,
  StaffAccount,
  StaffChange,
  StaffInvite,
} from '../model/admin';
import {
  getSettings,
  inviteStaff,
  listAudit,
  listModels,
  listStaff,
  replaceSettings,
  rollbackModel,
  rolloutModel,
  updateStaff,
} from './adminApi';

export const adminKeys = {
  all: ['admin'] as const,
  staff: () => [...adminKeys.all, 'staff'] as const,
  audit: (query: AuditQuery) => [...adminKeys.all, 'audit', query] as const,
  models: () => [...adminKeys.all, 'models'] as const,
  settings: () => [...adminKeys.all, 'settings'] as const,
};

/** Every admin change is in the audit log, so the log is refreshed after each. */
function useRefreshAudit() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [...adminKeys.all, 'audit'] });
}

export function useStaff() {
  return useQuery({ queryKey: adminKeys.staff(), queryFn: ({ signal }) => listStaff(signal) });
}

function useSetStaffAccount() {
  const queryClient = useQueryClient();
  const refreshAudit = useRefreshAudit();
  return async (account: StaffAccount) => {
    queryClient.setQueryData<StaffAccount[]>(adminKeys.staff(), (staff) => {
      if (!staff) return staff;
      const known = staff.some((s) => s.uid === account.uid);
      return known ? staff.map((s) => (s.uid === account.uid ? account : s)) : [...staff, account];
    });
    await refreshAudit();
  };
}

export function useInviteStaff() {
  const setAccount = useSetStaffAccount();
  return useMutation({
    mutationFn: (invite: StaffInvite) => inviteStaff(invite),
    onSuccess: setAccount,
  });
}

export function useUpdateStaff() {
  const setAccount = useSetStaffAccount();
  return useMutation({
    mutationFn: ({ uid, change }: { uid: string; change: StaffChange }) => updateStaff(uid, change),
    onSuccess: setAccount,
  });
}

export function useAudit(query: AuditQuery) {
  return useQuery({
    queryKey: adminKeys.audit(query),
    queryFn: ({ signal }) => listAudit(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useModels() {
  return useQuery({ queryKey: adminKeys.models(), queryFn: ({ signal }) => listModels(signal) });
}

function useSetModel() {
  const queryClient = useQueryClient();
  const refreshAudit = useRefreshAudit();
  return async (model: ModelStatus) => {
    queryClient.setQueryData<ModelStatus[]>(adminKeys.models(), (models) =>
      models?.map((m) => (m.id === model.id ? model : m)),
    );
    await refreshAudit();
  };
}

export function useRolloutModel() {
  const setModel = useSetModel();
  return useMutation({
    mutationFn: ({
      modelId,
      version,
      share,
    }: {
      modelId: string;
      version: string;
      share: number;
    }) => rolloutModel(modelId, version, share),
    onSuccess: setModel,
  });
}

export function useRollbackModel() {
  const setModel = useSetModel();
  return useMutation({
    mutationFn: (modelId: string) => rollbackModel(modelId),
    onSuccess: setModel,
  });
}

export function useSettings() {
  return useQuery({ queryKey: adminKeys.settings(), queryFn: ({ signal }) => getSettings(signal) });
}

export function useReplaceSettings() {
  const queryClient = useQueryClient();
  const refreshAudit = useRefreshAudit();
  return useMutation({
    mutationFn: (update: ClinicSettingsUpdate) => replaceSettings(update),
    onSuccess: async (settings) => {
      queryClient.setQueryData(adminKeys.settings(), settings);
      await refreshAudit();
    },
  });
}
