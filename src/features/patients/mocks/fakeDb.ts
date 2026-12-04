import type { BackendSchemas } from '@/api/schemas';
import type {
  CreatePatientBody,
  PatientDetailResponse,
  PatientSummaryResponse,
} from '../api/mappers';
import { createSeedPatients, type FakePatient } from './fixtures';

/*
 * The fake Backend's patient table. Lives in memory, so changes made while using
 * the portal (a new patient, a new prescription) last until the page reloads.
 * Tests reset it after each test.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const CODE_VALID_HOURS = 72;
// The same alphabet as the Backend: no 0/O or 1/I, which are easy to confuse.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let patients: FakePatient[] = createSeedPatients(new Date());

/** Like the Backend's code_has_expired: a pending code that ran out, or has no expiry. */
function codeHasExpired(patient: FakePatient, now: Date): boolean {
  if (patient.status !== 'pending') return false;
  return patient.code_expires_at === null || new Date(patient.code_expires_at) < now;
}

/** A row of GET /v1/staff/patients. */
export function toSummaryRow(patient: FakePatient, now = new Date()): PatientSummaryResponse {
  return {
    id: patient.id,
    full_name: patient.full_name,
    conditions: patient.conditions,
    status: patient.status,
    code_expired: codeHasExpired(patient, now),
    created_at: patient.created_at,
    enrolled_at: patient.enrolled_at,
    age: patient.age,
    sex: patient.sex,
    flag: patient.flag,
    archived_at: patient.archived_at ?? null,
  };
}

/** The body of GET /v1/staff/patients/{id}. */
export function toDetail(patient: FakePatient, now = new Date()): PatientDetailResponse {
  const { flag: _proposedFlag, ended_at: endedAt, ...stored } = patient;
  const monitoringEndsAt = endedAt
    ? new Date(endedAt)
    : patient.enrolled_at
      ? new Date(new Date(patient.enrolled_at).getTime() + patient.monitoring_days * DAY_MS)
      : null;
  return {
    ...stored,
    prescription: [...patient.prescription].sort((a, b) => a.name.localeCompare(b.name)),
    affected_side: patient.affected_side ?? null,
    dbs: patient.dbs ?? null,
    code_expired: codeHasExpired(patient, now),
    monitoring_ends_at: monitoringEndsAt?.toISOString() ?? null,
    archived_at: patient.archived_at ?? null,
  };
}

/** A one-time code like the Backend's: 8 characters as "K7QM-3XPA". */
function newEnrollmentCode(): string {
  const raw = Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) =>
    CODE_ALPHABET.charAt(n % CODE_ALPHABET.length),
  ).join('');
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export const fakePatientsDb = {
  all(): readonly FakePatient[] {
    return patients;
  },

  find(patientId: string): FakePatient | undefined {
    return patients.find((patient) => patient.id === patientId);
  },

  /** Register a patient, as POST /v1/staff/patients does. Returns them and their code. */
  register(
    input: CreatePatientBody,
    createdBy: string,
    now = new Date(),
  ): { patient: FakePatient; code: string } {
    const patient: FakePatient = {
      id: crypto.randomUUID(),
      full_name: input.full_name,
      phone: input.phone,
      age: input.age,
      sex: input.sex,
      conditions: input.conditions,
      created_at: now.toISOString(),
      created_by: createdBy,
      status: 'pending',
      code_expires_at: new Date(now.getTime() + CODE_VALID_HOURS * 60 * 60 * 1000).toISOString(),
      enrolled_at: null,
      monitoring_days: input.monitoring_days,
      affected_side: input.affected_side ?? null,
      dbs: input.dbs ?? null,
      push_notifications_on: false,
      prescription: [],
      flag: null,
    };
    patients = [...patients, patient];
    return { patient, code: newEnrollmentCode() };
  },

  /** Replace a patient's medicines, as PUT .../prescription does. Returns them by name. */
  replacePrescription(
    patientId: string,
    medicines: BackendSchemas['Medicine'][],
  ): BackendSchemas['MedicineOut'][] {
    const prescription = medicines
      .map((medicine) => ({ ...medicine, id: crypto.randomUUID() }))
      .sort((a, b) => a.name.localeCompare(b.name));
    patients = patients.map((patient) =>
      patient.id === patientId ? { ...patient, prescription } : patient,
    );
    return prescription;
  },

  /** Change details, as PATCH /v1/staff/patients/{id} does. */
  update(
    patientId: string,
    change: Partial<
      Pick<FakePatient, 'full_name' | 'phone' | 'monitoring_days' | 'affected_side' | 'dbs'>
    >,
  ): void {
    patients = patients.map((patient) =>
      patient.id === patientId ? { ...patient, ...change } : patient,
    );
  },

  /** End monitoring now, as POST .../end-monitoring does. */
  endMonitoring(patientId: string, now = new Date()): void {
    patients = patients.map((patient) =>
      patient.id === patientId
        ? { ...patient, status: 'ended', ended_at: now.toISOString() }
        : patient,
    );
  },

  /** A new code for a patient yet to enroll, as POST .../enrollment-code (proposed) does. */
  reissueCode(patientId: string, now = new Date()): { code: string; expiresAt: string } {
    const expiresAt = new Date(now.getTime() + CODE_VALID_HOURS * 60 * 60 * 1000).toISOString();
    patients = patients.map((patient) =>
      patient.id === patientId ? { ...patient, code_expires_at: expiresAt } : patient,
    );
    return { code: newEnrollmentCode(), expiresAt };
  },

  /**
   * Archive a patient, as POST .../archive does. A code they haven't used stops working.
   * The handler checks they can be archived.
   */
  archive(patientId: string, now = new Date()): void {
    patients = patients.map((patient) =>
      patient.id === patientId
        ? {
            ...patient,
            archived_at: now.toISOString(),
            code_expires_at: patient.status === 'pending' ? null : patient.code_expires_at,
          }
        : patient,
    );
  },

  /** Back in the lists, as POST .../restore does. */
  restore(patientId: string): void {
    patients = patients.map((patient) =>
      patient.id === patientId ? { ...patient, archived_at: null } : patient,
    );
  },

  /** Gone for good, as POST .../delete does. */
  remove(patientId: string): void {
    patients = patients.filter((patient) => patient.id !== patientId);
  },

  /** Back to the seed patients. */
  reset(): void {
    patients = createSeedPatients(new Date());
  },
};
