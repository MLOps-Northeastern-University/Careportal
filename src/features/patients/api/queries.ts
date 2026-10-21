import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listPatients, type PatientListQuery } from './patientsApi';

/**
 * Cache keys for patient data, in one place. Invalidating patientKeys.all
 * refreshes every patient query, e.g. after registering a patient.
 */
export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (query: PatientListQuery) => [...patientKeys.lists(), query] as const,
};

/** The patient list. While a new search loads, the previous results stay on screen. */
export function usePatientList(query: PatientListQuery) {
  return useQuery({
    queryKey: patientKeys.list(query),
    queryFn: ({ signal }) => listPatients(query, signal),
    placeholderData: keepPreviousData,
  });
}
