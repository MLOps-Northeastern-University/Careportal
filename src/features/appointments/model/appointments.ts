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

/** The form as typed: date and time in the browser's time zone. */
export interface BookingDraft {
  date: string;
  time: string;
  minutes: string;
  kind: AppointmentKind;
  withWhom: string;
  location: string;
  videoUrl: string;
  note: string;
}

export type BookingErrors = Partial<Record<keyof BookingDraft, string>>;

export const MINUTE_CHOICES = [15, 30, 45, 60, 90] as const;
export const DEFAULT_MINUTES = 30;
/** The Backend's limits (AppointmentIn, RequestAnswer). */
export const NOTE_MAX_LENGTH = 500;
const WITH_MAX = 200;
const LOCATION_MAX = 300;
const LINK_MAX = 500;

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

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-11-24" and "15:30" in the browser's time zone, for date and time inputs. */
export function toInputs(date: Date): { date: string; time: string } {
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/**
 * A new form, or one filled from an appointment being moved. A new one starts at the
 * patient's first preferred time still ahead, if they gave one, else empty.
 */
export function bookingDraft(
  from: { appointment?: Appointment | null; preferred?: readonly Date[] },
  now: Date,
): BookingDraft {
  const a = from.appointment;
  if (a) {
    return {
      ...toInputs(a.start),
      minutes: String(Math.round((a.end.getTime() - a.start.getTime()) / 60_000)),
      kind: a.kind,
      withWhom: a.withWhom ?? '',
      location: a.location ?? '',
      videoUrl: a.videoUrl ?? '',
      note: '',
    };
  }
  const ahead = from.preferred?.find((t) => t.getTime() > now.getTime());
  return {
    ...(ahead ? toInputs(ahead) : { date: '', time: '' }),
    minutes: String(DEFAULT_MINUTES),
    kind: 'in_person',
    withWhom: '',
    location: '',
    videoUrl: '',
    note: '',
  };
}

export type BookingCheck =
  { ok: true; booking: Booking; note: string | null } | { ok: false; errors: BookingErrors };

/** What's wrong with the form, field by field, or the booking to send. */
export function checkBooking(draft: BookingDraft, now: Date): BookingCheck {
  const errors: BookingErrors = {};
  if (!draft.date) errors.date = 'Choose a date.';
  if (!draft.time) errors.time = 'Choose a time.';
  const start = draft.date && draft.time ? new Date(`${draft.date}T${draft.time}`) : null;
  if (start && Number.isNaN(start.getTime())) errors.date = 'That isn’t a date.';
  else if (start && start.getTime() < now.getTime()) errors.time = 'That time has passed.';
  const minutes = Number(draft.minutes);
  if (!Number.isInteger(minutes) || minutes < 10 || minutes > 240) {
    errors.minutes = 'Between 10 minutes and 4 hours.';
  }
  const withWhom = draft.withWhom.trim();
  const location = draft.location.trim();
  const videoUrl = draft.videoUrl.trim();
  const note = draft.note.trim();
  if (withWhom.length > WITH_MAX) errors.withWhom = `At most ${WITH_MAX} characters.`;
  if (draft.kind === 'in_person' && location.length > LOCATION_MAX) {
    errors.location = `At most ${LOCATION_MAX} characters.`;
  }
  if (draft.kind === 'video') {
    if (!videoUrl) errors.videoUrl = 'Add the link the patient joins with.';
    else if (!/^https:\/\/\S+$/.test(videoUrl)) errors.videoUrl = 'A link starting https://';
    else if (videoUrl.length > LINK_MAX) errors.videoUrl = `At most ${LINK_MAX} characters.`;
  }
  if (note.length > NOTE_MAX_LENGTH) errors.note = `At most ${NOTE_MAX_LENGTH} characters.`;
  if (Object.keys(errors).length > 0 || !start) return { ok: false, errors };
  return {
    ok: true,
    booking: {
      start,
      minutes,
      kind: draft.kind,
      withWhom: withWhom || null,
      location: draft.kind === 'in_person' ? location || null : null,
      videoUrl: draft.kind === 'video' ? videoUrl : null,
    },
    note: note || null,
  };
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
