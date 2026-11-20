import type { BackendSchemas } from '@/api/schemas';
import type { PatientUpdate } from '../model/carePlan';
import type { EnrollmentCode, NewPatient } from '../model/enrollment';
import type { Medicine, MedicineInput } from '../model/medicine';
import type { PatientDetail, PatientFlag, PatientSummary, Sex } from '../model/patient';

/*
 * The only place that knows the Backend's field names. A Backend change is fixed
 * here: regenerate the types, and the compiler points to the line to update.
 */

/**
 * Fields the portal can show but the Backend doesn't send yet. All optional, so
 * today's Backend works without them. Listed in openapi/PROPOSED.md: when the
 * Backend adds one, regenerate the types and remove it from here.
 */
export interface ProposedPatientSummaryFields {
  age?: number | null;
  sex?: Sex | null;
  flag?: { kind: string; value?: number | null } | null;
}

/** A patient-list row as the Backend sends it, including the proposed fields. */
export type PatientSummaryResponse = BackendSchemas['PatientSummary'] &
  ProposedPatientSummaryFields;

const toDate = (value: string) => new Date(value);
const toOptionalDate = (value: string | null) => (value ? new Date(value) : null);

function toFlag(flag: ProposedPatientSummaryFields['flag']): PatientFlag | undefined {
  if (!flag) return undefined;
  return { kind: flag.kind, value: flag.value ?? undefined };
}

// ---------- Backend → portal ----------

export function toPatientSummary(dto: PatientSummaryResponse): PatientSummary {
  return {
    id: dto.id,
    fullName: dto.full_name,
    conditions: dto.conditions,
    status: dto.status,
    codeExpired: dto.code_expired,
    createdAt: toDate(dto.created_at),
    enrolledAt: toOptionalDate(dto.enrolled_at),
    age: dto.age ?? undefined,
    sex: dto.sex ?? undefined,
    flag: toFlag(dto.flag),
  };
}

export function toMedicine(dto: BackendSchemas['MedicineOut']): Medicine {
  return { id: dto.id, name: dto.name, dose: dto.dose, times: dto.times };
}

export function toPatientDetail(dto: BackendSchemas['PatientDetail']): PatientDetail {
  return {
    id: dto.id,
    fullName: dto.full_name,
    phone: dto.phone,
    age: dto.age,
    sex: dto.sex,
    conditions: dto.conditions,
    createdAt: toDate(dto.created_at),
    createdBy: dto.created_by,
    status: dto.status,
    codeExpired: dto.code_expired,
    codeExpiresAt: toOptionalDate(dto.code_expires_at),
    enrolledAt: toOptionalDate(dto.enrolled_at),
    monitoringDays: dto.monitoring_days,
    monitoringEndsAt: toOptionalDate(dto.monitoring_ends_at),
    pushNotificationsOn: dto.push_notifications_on,
    affectedSide: dto.affected_side ?? null,
    dbs: dto.dbs ?? null,
    prescription: dto.prescription.map(toMedicine),
  };
}

export function toEnrollmentCode(dto: BackendSchemas['CreatePatientResponse']): EnrollmentCode {
  return {
    patientId: dto.patient_id,
    code: dto.one_time_code,
    expiresAt: toDate(dto.code_expires_at),
    conditions: dto.conditions,
    monitoringDays: dto.monitoring_days,
  };
}

// ---------- portal → Backend ----------

export function toCreatePatientRequest(
  patient: NewPatient,
): BackendSchemas['CreatePatientRequest'] {
  return {
    full_name: patient.fullName.trim(),
    phone: patient.phone.trim(),
    age: patient.age,
    sex: patient.sex,
    conditions: patient.conditions,
    monitoring_days: patient.monitoringDays,
    affected_side: patient.affectedSide,
    dbs: patient.dbs,
  };
}

/** Only the fields given: the Backend leaves the rest as they are. */
export function toUpdatePatientRequest(
  update: PatientUpdate,
): BackendSchemas['UpdatePatientRequest'] {
  const body: BackendSchemas['UpdatePatientRequest'] = {};
  if (update.fullName !== undefined) body.full_name = update.fullName.trim();
  if (update.phone !== undefined) body.phone = update.phone.trim();
  if (update.monitoringDays !== undefined) body.monitoring_days = update.monitoringDays;
  if (update.affectedSide !== undefined) body.affected_side = update.affectedSide;
  if (update.dbs !== undefined) body.dbs = update.dbs;
  return body;
}

export function toPrescriptionUpdate(
  medicines: readonly MedicineInput[],
): BackendSchemas['PrescriptionUpdate'] {
  return {
    medicines: medicines.map(({ name, dose, times }) => ({
      name: name.trim(),
      dose: dose.trim(),
      times: [...times],
    })),
  };
}
