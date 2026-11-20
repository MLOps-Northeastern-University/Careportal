import type { BackendSchemas } from '@/api/schemas';
import { addDays, dayIn, DEFAULT_CLINIC_ZONE, isWeekend, zonedTime } from '../model/clinicTime';

/*
 * The fake Backend's appointments and patients' requests, in memory. Seeded relative to
 * now, so the demo always has something waiting and something booked.
 */

type StaffAppointment = BackendSchemas['StaffAppointment'];
type StaffRequest = BackendSchemas['StaffRequest'];

export const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
export const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
export const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';
export const THOMAS = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const CLINIC = {
  zone: DEFAULT_CLINIC_ZONE,
  opens: '09:00',
  closes: '17:00',
  slotMinutes: 30,
};

/** The clinic's `n`th weekday after today, at `hour` o'clock on its clock. */
function at(now: Date, n: number, hour: number): Date {
  let day = dayIn(now, CLINIC.zone);
  for (let left = n; left > 0;) {
    day = addDays(day, 1);
    if (!isWeekend(day)) left--;
  }
  return zonedTime(day, `${String(hour).padStart(2, '0')}:00`, CLINIC.zone);
}

function seed(now: Date) {
  const appointments: StaffAppointment[] = [
    {
      appointment_id: 'apt_1',
      patient_id: DANIEL,
      patient_name: 'Daniel Okafor',
      start: at(now, 1, 10).toISOString(),
      end: new Date(at(now, 1, 10).getTime() + 30 * 60_000).toISOString(),
      type: 'in_person',
      with_whom: 'Dr Elena Ruiz',
      location: 'Movement Disorders Clinic, room 4',
      video_url: null,
      status: 'confirmed',
      request_id: null,
    },
    {
      appointment_id: 'apt_2',
      patient_id: THOMAS,
      patient_name: 'Thomas Weber',
      start: at(now, 2, 14).toISOString(),
      end: new Date(at(now, 2, 14).getTime() + 30 * 60_000).toISOString(),
      type: 'video',
      with_whom: 'Dr Samuel Park',
      location: null,
      video_url: 'https://meet.example.org/mednova-weber',
      status: 'confirmed',
      request_id: null,
    },
  ];
  const requests: StaffRequest[] = [
    {
      request_id: 'req_1',
      patient_id: MARIA,
      patient_name: 'Maria Alvarez',
      type: 'appointment',
      reason: 'My afternoon doses wear off sooner than they used to.',
      preferred_times: [at(now, 2, 9).toISOString()],
      status: 'open',
      note: null,
      created_at: new Date(now.getTime() - 26 * HOUR_MS).toISOString(),
      updated_at: null,
      appointment: null,
    },
    {
      request_id: 'req_2',
      patient_id: HELEN,
      patient_name: 'Helen Brooks',
      type: 'urgent_appointment',
      reason: 'I fell twice this week, both times in the evening.',
      preferred_times: [],
      status: 'open',
      note: null,
      created_at: new Date(now.getTime() - 3 * HOUR_MS).toISOString(),
      updated_at: null,
      appointment: null,
    },
    {
      request_id: 'req_3',
      patient_id: MARIA,
      patient_name: 'Maria Alvarez',
      type: 'call_back',
      reason: 'Can someone call about the new evening tablet?',
      preferred_times: [],
      status: 'open',
      note: null,
      created_at: new Date(now.getTime() - 2 * DAY_MS).toISOString(),
      updated_at: null,
      appointment: null,
    },
  ];
  return { appointments, requests, next: { apt: 3 } };
}

let data = seed(new Date());

export const fakeAppointments = {
  appointments: () => data.appointments,
  requests: () => data.requests,
  nextAppointmentId: () => `apt_${data.next.apt++}`,
  putAppointment(a: StaffAppointment) {
    data.appointments = [
      ...data.appointments.filter((x) => x.appointment_id !== a.appointment_id),
      a,
    ];
  },
  putRequest(r: StaffRequest) {
    data.requests = data.requests.map((x) => (x.request_id === r.request_id ? r : x));
  },
  reset(now = new Date()) {
    data = seed(now);
  },
};
