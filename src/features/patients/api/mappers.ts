import type { BackendSchemas } from '@/api/schemas';
import type { PatientFlag, PatientSummary, Sex } from '../model/patient';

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

function toFlag(flag: ProposedPatientSummaryFields['flag']): PatientFlag | undefined {
  if (!flag) return undefined;
  return { kind: flag.kind, value: flag.value ?? undefined };
}

/** The only place that knows the Backend's field names. A Backend change is fixed here. */
export function toPatientSummary(dto: PatientSummaryResponse): PatientSummary {
  return {
    id: dto.id,
    fullName: dto.full_name,
    conditions: dto.conditions,
    status: dto.status,
    codeExpired: dto.code_expired,
    createdAt: new Date(dto.created_at),
    enrolledAt: dto.enrolled_at ? new Date(dto.enrolled_at) : null,
    age: dto.age ?? undefined,
    sex: dto.sex ?? undefined,
    flag: toFlag(dto.flag),
  };
}
