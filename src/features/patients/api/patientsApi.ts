import { backend, unwrap } from '@/api/client';
import type { PatientUpdate } from '../model/carePlan';
import type { EnrollmentCode, NewPatient } from '../model/enrollment';
import type { Medicine, MedicineInput } from '../model/medicine';
import type { EnrollmentStatus, PatientDetail, PatientPage } from '../model/patient';
import {
  toCreatePatientRequest,
  toEnrollmentCode,
  toMedicine,
  toPatientDetail,
  toPatientSummary,
  toPrescriptionUpdate,
  toUpdatePatientRequest,
  type PatientSummaryResponse,
} from './mappers';

/*
 * The Backend's staff endpoints for patients. The only code that knows these paths.
 * Errors arrive as ApiError (with the Backend's message), network failures as NetworkError.
 */

export interface PatientListQuery {
  status?: EnrollmentStatus;
  /** Part of a patient's name. */
  search?: string;
  /** The Backend allows 1 to 100. */
  limit?: number;
  offset?: number;
  /** Only archived patients. Otherwise only the others. */
  archived?: boolean;
}

/** The largest page the Backend allows. Enough for a clinic's whole patient list. */
export const MAX_PAGE_SIZE = 100;

/** GET /v1/staff/patients */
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
          archived: query.archived || undefined,
        },
      },
      signal,
    }),
  );

  return {
    total: data.total,
    patients: (data.patients as PatientSummaryResponse[]).map(toPatientSummary),
  };
}

/** GET /v1/staff/patients/{id}. A 404 ApiError if there's no such patient. */
export async function getPatient(patientId: string, signal?: AbortSignal): Promise<PatientDetail> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}', {
      params: { path: { patient_id: patientId } },
      signal,
    }),
  );
  return toPatientDetail(data);
}

/**
 * POST /v1/staff/patients. Registers a patient at discharge and returns their
 * one-time code. The code is in this response only, so show it right away.
 */
export async function registerPatient(patient: NewPatient): Promise<EnrollmentCode> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients', { body: toCreatePatientRequest(patient) }),
  );
  return toEnrollmentCode(data);
}

/**
 * PATCH /v1/staff/patients/{id}: only the fields given change. Returns the patient
 * as they are now. 409 once monitoring has ended for monitoringDays, 422 for a
 * length that would end before today.
 */
export async function updatePatient(
  patientId: string,
  update: PatientUpdate,
): Promise<PatientDetail> {
  const data = await unwrap(
    backend.PATCH('/v1/staff/patients/{patient_id}', {
      params: { path: { patient_id: patientId } },
      body: toUpdatePatientRequest(update),
    }),
  );
  return toPatientDetail(data);
}

/**
 * PUT /v1/staff/patients/{id}/prescription. Replaces the patient's medicines with
 * this list (an empty list stops them all). The Backend keeps the old ones as history.
 */
export async function replacePrescription(
  patientId: string,
  medicines: readonly MedicineInput[],
): Promise<Medicine[]> {
  const data = await unwrap(
    backend.PUT('/v1/staff/patients/{patient_id}/prescription', {
      params: { path: { patient_id: patientId } },
      body: toPrescriptionUpdate(medicines),
    }),
  );
  return data.map(toMedicine);
}

const patientPath = (patientId: string) => ({ path: { patient_id: patientId } });

/**
 * POST /v1/staff/patients/{id}/archive. Out of the lists and notifications, every record
 * kept. 409 while monitoring is active, or if they're archived already.
 */
export async function archivePatient(patientId: string): Promise<PatientDetail> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/archive', { params: patientPath(patientId) }),
  );
  return toPatientDetail(data);
}

/** POST /v1/staff/patients/{id}/restore. Back in the lists. 409 if they aren't archived. */
export async function restorePatient(patientId: string): Promise<PatientDetail> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/restore', { params: patientPath(patientId) }),
  );
  return toPatientDetail(data);
}

/**
 * POST /v1/staff/patients/{id}/delete: every record, for good. Admins only (403), an
 * archived patient only (409), and the name typed must be theirs (422).
 */
export async function deletePatient(patientId: string, confirmName: string): Promise<void> {
  await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/delete', {
      params: patientPath(patientId),
      body: { confirm_name: confirmName.trim() },
    }),
  );
}
