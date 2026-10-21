import type { BackendSchemas } from '@/api/schemas';
import type { ProposedPatientSummaryFields } from '../api/mappers';

/**
 * A patient as the fake Backend stores it: the Backend's PatientDetail without the
 * fields it computes on the fly (code_expired, monitoring_ends_at), plus the
 * proposed list flag. Typed with the generated contract, so a Backend change
 * breaks these at compile time too.
 */
export type FakePatient = Omit<
  BackendSchemas['PatientDetail'],
  'code_expired' | 'monitoring_ends_at'
> & {
  flag: ProposedPatientSummaryFields['flag'];
};

const HOUR_MS = 60 * 60 * 1000;
const STAFF = 'fake-staff-nurse';

const levodopa = (id: string, times: string[]): BackendSchemas['MedicineOut'] => ({
  id,
  name: 'Levodopa/Carbidopa',
  dose: '100/25 mg',
  times,
});

/**
 * Synthetic patients, not real people. Covers every flag group and every
 * enrollment status. Code expiry is relative to `now`, so a pending code is
 * still valid and an expired one has expired, whenever this runs.
 */
export function createSeedPatients(now: Date): FakePatient[] {
  const hoursFromNow = (hours: number) => new Date(now.getTime() + hours * HOUR_MS).toISOString();

  return [
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01',
      full_name: 'Maria Alvarez',
      phone: '+1 555 0101',
      age: 68,
      sex: 'female',
      conditions: ['parkinsons'],
      created_at: '2026-09-28T14:05:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-29T09:12:00Z',
      monitoring_days: 30,
      push_notifications_on: true,
      prescription: [
        levodopa('a1000000-0000-4000-8000-000000000101', ['07:00', '11:00', '15:00', '19:00']),
      ],
      flag: { kind: 'off_time_increase', value: 1.3 },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02',
      full_name: 'Daniel Okafor',
      phone: '+1 555 0102',
      age: 61,
      sex: 'male',
      conditions: ['parkinsons'],
      created_at: '2026-09-25T10:40:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-25T16:02:00Z',
      monitoring_days: 30,
      push_notifications_on: true,
      prescription: [
        {
          id: 'a1000000-0000-4000-8000-000000000201',
          name: 'Amantadine',
          dose: '100 mg',
          times: ['08:00', '14:00'],
        },
        levodopa('a1000000-0000-4000-8000-000000000202', [
          '07:00',
          '10:00',
          '13:00',
          '16:00',
          '19:00',
        ]),
      ],
      flag: { kind: 'dyskinesia_time', value: 3.1 },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03',
      full_name: 'Helen Brooks',
      phone: '+1 555 0103',
      age: 74,
      sex: 'female',
      conditions: ['parkinsons'],
      created_at: '2026-09-21T08:30:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-22T11:45:00Z',
      monitoring_days: 45,
      push_notifications_on: true,
      prescription: [
        levodopa('a1000000-0000-4000-8000-000000000301', ['08:00', '12:00', '16:00', '20:00']),
      ],
      flag: { kind: 'doses_not_logged', value: 0.29 },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04',
      full_name: 'Thomas Weber',
      phone: '+1 555 0104',
      age: 71,
      sex: 'male',
      conditions: ['parkinsons'],
      created_at: '2026-09-18T13:15:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-18T17:20:00Z',
      monitoring_days: 30,
      push_notifications_on: false,
      prescription: [levodopa('a1000000-0000-4000-8000-000000000401', ['08:00', '13:00', '18:00'])],
      flag: { kind: 'low_wear_time', value: 0.54 },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e05',
      full_name: 'Rajesh Iyer',
      phone: '+1 555 0105',
      age: 66,
      sex: 'male',
      conditions: ['parkinsons'],
      created_at: '2026-09-15T09:00:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-15T12:30:00Z',
      monitoring_days: 60,
      push_notifications_on: true,
      prescription: [
        levodopa('a1000000-0000-4000-8000-000000000501', ['08:00', '12:00', '16:00', '20:00']),
        {
          id: 'a1000000-0000-4000-8000-000000000502',
          name: 'Rasagiline',
          dose: '1 mg',
          times: ['08:00'],
        },
      ],
      flag: { kind: 'stable' },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e06',
      full_name: 'Ana Lima',
      phone: '+1 555 0106',
      age: 58,
      sex: 'female',
      conditions: ['parkinsons'],
      created_at: '2026-09-12T15:50:00Z',
      created_by: STAFF,
      status: 'active',
      code_expires_at: null,
      enrolled_at: '2026-09-13T10:05:00Z',
      monitoring_days: 30,
      push_notifications_on: true,
      prescription: [
        {
          id: 'a1000000-0000-4000-8000-000000000601',
          name: 'Pramipexole',
          dose: '0.25 mg',
          times: ['08:00', '14:00', '20:00'],
        },
      ],
      flag: { kind: 'stable' },
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07',
      full_name: 'George Mensah',
      phone: '+1 555 0107',
      age: 70,
      sex: 'male',
      conditions: ['parkinsons'],
      created_at: '2026-10-20T16:10:00Z',
      created_by: STAFF,
      status: 'pending',
      code_expires_at: hoursFromNow(48),
      enrolled_at: null,
      monitoring_days: 30,
      push_notifications_on: false,
      prescription: [levodopa('a1000000-0000-4000-8000-000000000701', ['08:00', '12:00', '18:00'])],
      flag: null,
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e08',
      full_name: 'Priya Natarajan',
      phone: '+1 555 0108',
      age: 63,
      sex: 'female',
      conditions: ['parkinsons'],
      created_at: '2026-10-10T11:25:00Z',
      created_by: STAFF,
      status: 'pending',
      code_expires_at: hoursFromNow(-48),
      enrolled_at: null,
      monitoring_days: 30,
      push_notifications_on: false,
      prescription: [],
      flag: null,
    },
    {
      id: '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09',
      full_name: 'Walter Kim',
      phone: '+1 555 0109',
      age: 77,
      sex: 'male',
      conditions: ['parkinsons'],
      created_at: '2026-08-01T09:40:00Z',
      created_by: STAFF,
      status: 'ended',
      code_expires_at: null,
      enrolled_at: '2026-08-02T10:00:00Z',
      monitoring_days: 30,
      push_notifications_on: false,
      prescription: [],
      flag: null,
    },
  ];
}
