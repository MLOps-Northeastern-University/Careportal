import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { CarePlanUpdate, PatientUpdate } from '../model/carePlan';
import type { NewPatient } from '../model/enrollment';
import type { MedicineInput } from '../model/medicine';
import type { PatientDetail } from '../model/patient';
import {
  archivePatient,
  deletePatient,
  getPatient,
  listPatients,
  registerPatient,
  replacePrescription,
  restorePatient,
  updatePatient,
  type PatientListQuery,
} from './patientsApi';
import { endMonitoring, getCarePlan, replaceCarePlan, setLiveMode } from './carePlanApi';

/**
 * Cache keys for patient data, in one place. Invalidating patientKeys.all
 * refreshes every patient query.
 */
export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (query: PatientListQuery) => [...patientKeys.lists(), query] as const,
  details: () => [...patientKeys.all, 'detail'] as const,
  detail: (patientId: string) => [...patientKeys.details(), patientId] as const,
};

/** The patient list. While a new search loads, the previous results stay on screen. */
export function usePatientList(
  query: PatientListQuery,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: patientKeys.list(query),
    queryFn: ({ signal }) => listPatients(query, signal),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One patient's page. */
export function usePatient(patientId: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: patientKeys.detail(patientId),
    queryFn: ({ signal }) => getPatient(patientId, signal),
    enabled,
  });
}

/**
 * Register a patient. On success the patient list refreshes, so they appear in it.
 * The result holds the one-time code, so it's dropped from memory as soon as the
 * screen showing it closes (gcTime 0), rather than kept for minutes like other results.
 */
export function useRegisterPatient() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patient: NewPatient) => registerPatient(patient),
    gcTime: 0,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
  });
}

/**
 * Replace a patient's medicines. On success the patient's page shows the new list
 * straight away, then refreshes from the Backend to be sure.
 */
export function useReplacePrescription(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (medicines: readonly MedicineInput[]) => replacePrescription(patientId, medicines),
    onSuccess: async (prescription) => {
      queryClient.setQueryData<PatientDetail>(patientKeys.detail(patientId), (patient) =>
        patient ? { ...patient, prescription } : patient,
      );
      await queryClient.invalidateQueries({ queryKey: patientKeys.detail(patientId) });
    },
  });
}

export const carePlanKeys = {
  plan: (patientId: string) => [...patientKeys.all, 'care-plan', patientId] as const,
};

/**
 * After a change to one patient, refresh everything about them anywhere in the
 * portal (details, lists, monitoring, messages): every cached query whose key
 * names them. Saves this feature from knowing the others' keys.
 */
function useRefreshPatient(patientId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes(patientId) }),
      queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
    ]);
}

export function useCarePlan(patientId: string) {
  return useQuery({
    queryKey: carePlanKeys.plan(patientId),
    queryFn: ({ signal }) => getCarePlan(patientId, signal),
  });
}

export function useUpdatePatient(patientId: string) {
  const refresh = useRefreshPatient(patientId);
  return useMutation({
    mutationFn: (update: PatientUpdate) => updatePatient(patientId, update),
    onSuccess: refresh,
  });
}

export function useReplaceCarePlan(patientId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshPatient(patientId);
  return useMutation({
    mutationFn: (update: CarePlanUpdate) => replaceCarePlan(patientId, update),
    onSuccess: async (plan) => {
      queryClient.setQueryData(carePlanKeys.plan(patientId), plan);
      await refresh();
    },
  });
}

/** Live mode on or off; the care plan comes back with it, and the monitoring refreshes. */
export function useSetLiveMode(patientId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshPatient(patientId);
  return useMutation({
    mutationFn: (on: boolean) => setLiveMode(patientId, on),
    onSuccess: async (plan) => {
      queryClient.setQueryData(carePlanKeys.plan(patientId), plan);
      await refresh();
    },
  });
}

export function useEndMonitoring(patientId: string) {
  const refresh = useRefreshPatient(patientId);
  return useMutation({
    mutationFn: (reason: string) => endMonitoring(patientId, reason),
    onSuccess: refresh,
  });
}

/**
 * Archiving or restoring a patient changes more than their own queries: the
 * notifications, the inbox and the appointment queue leave them out or put them back.
 * It's rare, so everything on screen refreshes rather than this feature knowing every key.
 */
function useAfterArchiving(patientId: string) {
  const queryClient = useQueryClient();
  return (patient: PatientDetail) => {
    queryClient.setQueryData(patientKeys.detail(patientId), patient);
    // Not waited for: the change shows at once, from the reply.
    void queryClient.invalidateQueries();
  };
}

/** Archive a patient. 409 while monitoring is active. */
export function useArchivePatient(patientId: string) {
  const afterArchiving = useAfterArchiving(patientId);
  return useMutation({
    mutationFn: () => archivePatient(patientId),
    onSuccess: afterArchiving,
  });
}

/** Bring an archived patient back into the lists. */
export function useRestorePatient(patientId: string) {
  const afterArchiving = useAfterArchiving(patientId);
  return useMutation({
    mutationFn: () => restorePatient(patientId),
    onSuccess: afterArchiving,
  });
}

/**
 * Delete an archived patient for good (admins only), with their full name typed to
 * confirm. On success, off to the patient list, and nothing about them stays cached.
 */
export function useDeletePatient(patientId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: (confirmName: string) => deletePatient(patientId, confirmName),
    onSuccess: async () => {
      await navigate('/patients', { replace: true });
      queryClient.removeQueries({ predicate: (query) => query.queryKey.includes(patientId) });
      void queryClient.invalidateQueries();
    },
  });
}
