/**
 * The portal's own appointment types. Screens use these, never the Backend's shapes,
 * so a change there is absorbed in ../api/appointmentsApi.ts.
 */

export type AppointmentKind = 'in_person' | 'video';

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  start: Date;
  end: Date;
  kind: AppointmentKind;
  /** Who the patient sees. */
  withWhom: string | null;
  /** In person only. */
  location: string | null;
  /** Video only. */
  videoUrl: string | null;
  status: 'confirmed' | 'cancelled';
  /** The request it was booked for, if any. */
  requestId: string | null;
}

export type RequestType = 'appointment' | 'urgent_appointment' | 'call_back';
export type RequestStatus = 'open' | 'scheduled' | 'called_back' | 'closed';

/** A patient asking for an appointment (or a call back) from the CareLoop app. */
export interface AppointmentRequest {
  id: string;
  patientId: string;
  patientName: string;
  type: RequestType;
  reason: string;
  /** As the patient chose them. */
  preferredTimes: Date[];
  status: RequestStatus;
  /** The care team's answer, which the patient sees. */
  note: string | null;
  createdAt: Date;
  appointment: Appointment | null;
}

/** What the booking form sends: a time, how long, and how and where. */
export interface Booking {
  start: Date;
  minutes: number;
  kind: AppointmentKind;
  /** Empty means the patient's doctor (or whoever books it). */
  withWhom: string | null;
  /** Empty means the clinic. */
  location: string | null;
  videoUrl: string | null;
}

/** One bookable time on a day: free, or taken and by whom. */
export interface Slot {
  start: Date;
  end: Date;
  free: boolean;
  /** Taken: whose appointment it overlaps. Null when free, or simply past. */
  patientName: string | null;
  appointmentId: string | null;
}

/** A day's slots for booking an appointment of a given length with one person. */
export interface Availability {
  day: string;
  withWhom: string | null;
  /** The clinic's time zone, in which the day and its hours are. */
  zone: string;
  /** False on weekends. */
  open: boolean;
  opens: string;
  closes: string;
  slotMinutes: number;
  slots: Slot[];
}

/** The Backend's limit for a note to the patient (RequestAnswer). */
export const NOTE_MAX_LENGTH = 500;

export const KIND_LABELS: Record<AppointmentKind, string> = {
  in_person: 'In person',
  video: 'Video call',
};

export const REQUEST_LABELS: Record<RequestType, string> = {
  appointment: 'Appointment',
  urgent_appointment: 'Urgent appointment',
  call_back: 'Call back',
};

/** Requests the Appointments tab books. Call backs are answered in Messages. */
export function isBookable(request: Pick<AppointmentRequest, 'type'>): boolean {
  return request.type === 'appointment' || request.type === 'urgent_appointment';
}

/** The start of the day `date` falls on, in the browser's time zone. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Appointments by day, in order. Each day is its local midnight. */
export function groupByDay(
  appointments: readonly Appointment[],
): { day: Date; appointments: Appointment[] }[] {
  const days: { day: Date; appointments: Appointment[] }[] = [];
  for (const a of [...appointments].sort((x, y) => x.start.getTime() - y.start.getTime())) {
    const day = startOfDay(a.start);
    const last = days.at(-1);
    if (last && last.day.getTime() === day.getTime()) last.appointments.push(a);
    else days.push({ day, appointments: [a] });
  }
  return days;
}

/** Confirmed and not over yet: what's still to come. */
export function isUpcoming(appointment: Appointment, now: Date): boolean {
  return appointment.status === 'confirmed' && appointment.end.getTime() > now.getTime();
}
