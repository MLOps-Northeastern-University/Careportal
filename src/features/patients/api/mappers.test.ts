import { describe, expect, it } from 'vitest';
import type { BackendSchemas } from '@/api/schemas';
import { toPatientSummary } from './mappers';

/** Exactly what today's Backend sends: no proposed fields. */
const backendRow: BackendSchemas['PatientSummary'] = {
  id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01',
  full_name: 'Maria Alvarez',
  conditions: ['parkinsons'],
  status: 'active',
  code_expired: false,
  created_at: '2026-09-28T14:05:00Z',
  enrolled_at: '2026-09-29T09:12:00Z',
};

describe('toPatientSummary', () => {
  it("maps today's Backend row, leaving the proposed fields empty", () => {
    expect(toPatientSummary(backendRow)).toEqual({
      id: backendRow.id,
      fullName: 'Maria Alvarez',
      conditions: ['parkinsons'],
      status: 'active',
      codeExpired: false,
      createdAt: new Date('2026-09-28T14:05:00Z'),
      enrolledAt: new Date('2026-09-29T09:12:00Z'),
      age: undefined,
      sex: undefined,
      flag: undefined,
    });
  });

  it('maps the proposed fields when they are sent', () => {
    const patient = toPatientSummary({
      ...backendRow,
      age: 68,
      sex: 'female',
      flag: { kind: 'off_time_increase', value: 1.3 },
    });
    expect(patient).toMatchObject({
      age: 68,
      sex: 'female',
      flag: { kind: 'off_time_increase', value: 1.3 },
    });
  });

  it('treats nulls as missing', () => {
    const patient = toPatientSummary({
      ...backendRow,
      enrolled_at: null,
      age: null,
      sex: null,
      flag: { kind: 'stable', value: null },
    });
    expect(patient.enrolledAt).toBeNull();
    expect(patient.age).toBeUndefined();
    expect(patient.sex).toBeUndefined();
    expect(patient.flag).toEqual({ kind: 'stable', value: undefined });
    expect(toPatientSummary({ ...backendRow, flag: null }).flag).toBeUndefined();
  });
});
