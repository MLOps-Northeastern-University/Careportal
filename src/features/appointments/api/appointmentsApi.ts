import { backend, unwrap } from '@/api/client';
import type { BackendSchemas } from '@/api/schemas';
import type { Appointment, AppointmentRequest, Availability, Booking } from '../model/appointments';

/*
 * The Backend's appointment endpoints (app/routers/staff_appointments.py). The only code
 * that knows these paths and shapes. Errors arrive as ApiError (with the Backend's
 * message), network failures as NetworkError.
 */

export function toAppointment(a: BackendSchemas['StaffAppointment']): Appointment {
  return {
    id: a.appointment_id,
    patientId: a.patient_id,
    patientName: a.patient_name,
    start: new Date(a.start),
    end: new Date(a.end),
    kind: a.type,
    withWhom: a.with_whom,
    location: a.location,
    videoUrl: a.video_url,
    status: a.status,
    requestId: a.request_id,
  };
}

export function toRequest(r: BackendSchemas['StaffRequest']): AppointmentRequest {
  return {
    id: r.request_id,
    patientId: r.patient_id,
    patientName: r.patient_name,
    type: r.type,
    reason: r.reason,
    preferredTimes: r.preferred_times.map((t) => new Date(t)),
    status: r.status,
    note: r.note,
    createdAt: new Date(r.created_at),
    appointment: r.appointment ? toAppointment(r.appointment) : null,
  };
}

/** The booking as the Backend takes it: ISO time, and only the place or the link. */
export function toAppointmentIn(b: Booking): BackendSchemas['AppointmentIn'] {
  return {
    start: b.start.toISOString(),
    minutes: b.minutes,
    type: b.kind,
    with_whom: b.withWhom,
    location: b.kind === 'in_person' ? b.location : null,
    video_url: b.kind === 'video' ? b.videoUrl : null,
  };
}

export function toAvailability(a: BackendSchemas['Availability']): Availability {
  return {
    day: a.day,
    withWhom: a.with_whom,
    zone: a.timezone,
    open: a.open,
    opens: a.opens,
    closes: a.closes,
    slotMinutes: a.slot_minutes,
    slots: a.slots.map((s) => ({
      start: new Date(s.start),
      end: new Date(s.end),
      free: s.free,
      patientName: s.patient_name ?? null,
      appointmentId: s.appointment_id ?? null,
    })),
  };
}

const patientPath = (patientId: string) => ({ patient_id: patientId });

export interface AvailabilityQuery {
  day: string;
  /** Whose appointments count. Empty: everyone's. */
  withWhom: string;
  minutes: number;
  /** The appointment being moved, which doesn't count against itself. */
  ignore?: string;
}

/** GET /v1/staff/availability: a day's slots in clinic hours, free or taken. */
export async function getAvailability(
  query: AvailabilityQuery,
  signal?: AbortSignal,
): Promise<Availability> {
  const data = await unwrap(
    backend.GET('/v1/staff/availability', {
      params: {
        query: {
          day: query.day,
          with_whom: query.withWhom || undefined,
          minutes: query.minutes,
          ignore: query.ignore,
        },
      },
      signal,
    }),
  );
  return toAvailability(data);
}

/** GET /v1/staff/doctors: who appointments can be with. */
export async function listDoctors(signal?: AbortSignal): Promise<string[]> {
  const data = await unwrap(backend.GET('/v1/staff/doctors', { signal }));
  return data.doctors;
}

/** GET /v1/staff/appointment-requests: everyone waiting for a booking, urgent first. */
export async function listWaitingRequests(signal?: AbortSignal): Promise<AppointmentRequest[]> {
  const data = await unwrap(
    backend.GET('/v1/staff/appointment-requests', {
      params: { query: { status: 'open' } },
      signal,
    }),
  );
  return data.requests.map(toRequest);
}

/** GET /v1/staff/patients/{id}/requests: theirs, open first, call backs too. */
export async function listPatientRequests(
  patientId: string,
  signal?: AbortSignal,
): Promise<AppointmentRequest[]> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/requests', {
      params: { path: patientPath(patientId) },
      signal,
    }),
  );
  return data.requests.map(toRequest);
}

export type Answer =
  | { status: 'scheduled'; booking: Booking; note: string | null }
  | { status: 'closed'; note: string | null };

/** POST /v1/staff/patients/{id}/requests/{req}/answer */
export async function answerRequest(
  patientId: string,
  requestId: string,
  answer: Answer,
): Promise<AppointmentRequest> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/requests/{request_id}/answer', {
      params: { path: { ...patientPath(patientId), request_id: requestId } },
      body: {
        status: answer.status,
        note: answer.note,
        appointment: answer.status === 'scheduled' ? toAppointmentIn(answer.booking) : null,
      },
    }),
  );
  return toRequest(data);
}

/** GET /v1/staff/appointments: the clinic's confirmed appointments between two times. */
export async function listSchedule(
  range: { start: Date; end: Date },
  signal?: AbortSignal,
): Promise<Appointment[]> {
  const data = await unwrap(
    backend.GET('/v1/staff/appointments', {
      params: { query: { start: range.start.toISOString(), end: range.end.toISOString() } },
      signal,
    }),
  );
  return data.appointments.map(toAppointment);
}

/** GET /v1/staff/patients/{id}/appointments: theirs, cancelled too, soonest first. */
export async function listPatientAppointments(
  patientId: string,
  signal?: AbortSignal,
): Promise<Appointment[]> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/appointments', {
      params: { path: patientPath(patientId) },
      signal,
    }),
  );
  return data.appointments.map(toAppointment);
}

/** POST /v1/staff/patients/{id}/appointments: one they didn't ask for, like a follow-up. */
export async function bookAppointment(patientId: string, booking: Booking): Promise<Appointment> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/appointments', {
      params: { path: patientPath(patientId) },
      body: toAppointmentIn(booking),
    }),
  );
  return toAppointment(data);
}

/** PATCH /v1/staff/patients/{id}/appointments/{apt}: the whole booking, as the form has it. */
export async function moveAppointment(
  patientId: string,
  appointmentId: string,
  booking: Booking,
): Promise<Appointment> {
  const data = await unwrap(
    backend.PATCH('/v1/staff/patients/{patient_id}/appointments/{appointment_id}', {
      params: { path: { ...patientPath(patientId), appointment_id: appointmentId } },
      body: toAppointmentIn(booking),
    }),
  );
  return toAppointment(data);
}

/** POST /v1/staff/patients/{id}/appointments/{apt}/cancel */
export async function cancelAppointment(
  patientId: string,
  appointmentId: string,
): Promise<Appointment> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/appointments/{appointment_id}/cancel', {
      params: { path: { ...patientPath(patientId), appointment_id: appointmentId } },
    }),
  );
  return toAppointment(data);
}
