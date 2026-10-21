import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewPatient } from '../model/enrollment';
import type { MedicineInput } from '../model/medicine';
import type { PatientDetail } from '../model/patient';
import {
  getPatient,
  listPatients,
  registerPatient,
  replacePrescription,
  type PatientListQuery,
} from './patientsApi';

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
export function usePatientList(query: PatientListQuery) {
  return useQuery({
    queryKey: patientKeys.list(query),
    queryFn: ({ signal }) => listPatients(query, signal),
    placeholderData: keepPreviousData,
  });
}

/** One patient's page. */
export function usePatient(patientId: string) {
  return useQuery({
    queryKey: patientKeys.detail(patientId),
    queryFn: ({ signal }) => getPatient(patientId, signal),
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
