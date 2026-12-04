import { describe, expect, it } from 'vitest';
import type { BackendSchemas } from '@/api/schemas';
import {
  toCreatePatientRequest,
  toEnrollmentCode,
  toPatientDetail,
  toPrescriptionUpdate,
  toUpdatePatientRequest,
} from './mappers';

const detail: BackendSchemas['PatientDetail'] = {
  id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01',
  full_name: 'Maria Alvarez',
  phone: '+1 555 0101',
  age: 68,
  sex: 'female',
  conditions: ['parkinsons'],
  created_at: '2026-09-28T14:05:00Z',
  created_by: 'staff-uid',
  status: 'active',
  code_expired: false,
  code_expires_at: null,
  enrolled_at: '2026-09-29T09:12:00Z',
  monitoring_days: 30,
  monitoring_ends_at: '2026-10-29T09:12:00Z',
  push_notifications_on: true,
  affected_side: 'right',
  dbs: false,
  prescription: [{ id: 'med-1', name: 'Levodopa/Carbidopa', dose: '100/25 mg', times: ['07:00'] }],
};

describe('toPatientDetail', () => {
  it('maps every field, with dates as Date objects', () => {
    expect(toPatientDetail(detail)).toEqual({
      id: detail.id,
      fullName: 'Maria Alvarez',
      phone: '+1 555 0101',
      age: 68,
      sex: 'female',
      conditions: ['parkinsons'],
      createdAt: new Date('2026-09-28T14:05:00Z'),
      createdBy: 'staff-uid',
      status: 'active',
      codeExpired: false,
      codeExpiresAt: null,
      enrolledAt: new Date('2026-09-29T09:12:00Z'),
      monitoringDays: 30,
      monitoringEndsAt: new Date('2026-10-29T09:12:00Z'),
      pushNotificationsOn: true,
      affectedSide: 'right',
      dbs: false,
      prescription: [
        { id: 'med-1', name: 'Levodopa/Carbidopa', dose: '100/25 mg', times: ['07:00'] },
      ],
      archivedAt: null,
    });
  });

  it('maps when they were archived', () => {
    expect(toPatientDetail({ ...detail, archived_at: '2026-10-18T10:00:00Z' })).toMatchObject({
      archivedAt: new Date('2026-10-18T10:00:00Z'),
    });
  });

  it("maps the Parkinson's side and DBS when the Backend sends them", () => {
    expect(toPatientDetail({ ...detail, affected_side: 'left', dbs: true })).toMatchObject({
      affectedSide: 'left',
      dbs: true,
    });
  });

  it('reads a side or DBS the Backend leaves out as not known', () => {
    const { affected_side: _side, dbs: _dbs, ...older } = detail;
    expect(toPatientDetail(older)).toMatchObject({ affectedSide: null, dbs: null });
  });
});

describe('toEnrollmentCode', () => {
  it('maps the one-time code response', () => {
    expect(
      toEnrollmentCode({
        patient_id: 'p-1',
        one_time_code: 'K7QM-3XPA',
        code_expires_at: '2026-10-24T12:00:00Z',
        conditions: ['parkinsons'],
        monitoring_days: 30,
      }),
    ).toEqual({
      patientId: 'p-1',
      code: 'K7QM-3XPA',
      expiresAt: new Date('2026-10-24T12:00:00Z'),
      conditions: ['parkinsons'],
      monitoringDays: 30,
    });
  });
});

describe('toCreatePatientRequest', () => {
  it("uses the Backend's field names and trims what staff typed", () => {
    expect(
      toCreatePatientRequest({
        fullName: '  Maria Alvarez ',
        phone: ' +1 555 0101 ',
        age: 68,
        sex: 'female',
        conditions: ['parkinsons'],
        monitoringDays: 30,
        affectedSide: 'left',
        dbs: null,
      }),
    ).toEqual({
      full_name: 'Maria Alvarez',
      phone: '+1 555 0101',
      age: 68,
      sex: 'female',
      conditions: ['parkinsons'],
      monitoring_days: 30,
      affected_side: 'left',
      dbs: null,
    });
  });
});

describe('toUpdatePatientRequest', () => {
  it('sends only the fields given, so the Backend keeps the rest', () => {
    expect(toUpdatePatientRequest({ phone: ' +1 555 0111 ', dbs: true })).toEqual({
      phone: '+1 555 0111',
      dbs: true,
    });
  });

  it('sends null to clear a side or DBS back to not known', () => {
    expect(toUpdatePatientRequest({ affectedSide: null, dbs: null })).toEqual({
      affected_side: null,
      dbs: null,
    });
  });
});

describe("toCreatePatientRequest, Parkinson's", () => {
  it('sends side and DBS only when known', () => {
    const request = toCreatePatientRequest({
      fullName: 'Maria Alvarez',
      phone: '+1 555 0101',
      age: 68,
      sex: 'female',
      conditions: ['parkinsons'],
      monitoringDays: 30,
      affectedSide: 'right',
      dbs: false,
    });
    expect(request).toMatchObject({ affected_side: 'right', dbs: false });
  });
});

describe('toPrescriptionUpdate', () => {
  it('wraps the medicines and trims names and doses', () => {
    expect(
      toPrescriptionUpdate([{ name: ' Rasagiline ', dose: ' 1 mg', times: ['08:00'] }]),
    ).toEqual({ medicines: [{ name: 'Rasagiline', dose: '1 mg', times: ['08:00'] }] });
  });

  it('sends an empty list to stop every medicine', () => {
    expect(toPrescriptionUpdate([])).toEqual({ medicines: [] });
  });
});
