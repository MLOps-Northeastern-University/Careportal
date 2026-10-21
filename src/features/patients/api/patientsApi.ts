import { backend, unwrap } from '@/api/client';
import type { EnrollmentStatus, PatientPage } from '../model/patient';
import { toPatientSummary, type PatientSummaryResponse } from './mappers';

export interface PatientListQuery {
  status?: EnrollmentStatus;
  /** Part of a patient's name. */
  search?: string;
  /** The Backend allows 1 to 100. */
  limit?: number;
  offset?: number;
}

/** The largest page the Backend allows. Enough for a clinic's whole patient list. */
export const MAX_PAGE_SIZE = 100;

/** GET /v1/staff/patients. The only code that knows this path. */
export async function listPatients(
  query: PatientListQuery = {},
  signal?: AbortSignal,
): Promise<PatientPage> {
  const search = query.search?.trim();
  const data = await unwrap(
    backend.GET('/v1/staff/patients', {
      params: {
        query: {
          status: query.status,
          search: search || undefined,
          limit: query.limit ?? MAX_PAGE_SIZE,
          offset: query.offset,
        },
      },
      signal,
    }),
  );

  return {
    total: data.total,
    // The proposed fields aren't in the contract yet, so the response is read as including them.
    patients: (data.patients as PatientSummaryResponse[]).map(toPatientSummary),
  };
}
