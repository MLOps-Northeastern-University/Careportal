import {
  NOTE_MAX_LENGTH,
  type Appointment,
  type AppointmentKind,
  type Booking,
} from './appointments';
import { dayIn, firstOpenDay, isWeekend, zonedTime } from './clinicTime';

/** The doctors select's choice for typing a name that isn't in the list. */
export const SOMEONE_ELSE = '__someone_else__';

export const MINUTE_CHOICES = [15, 30, 45, 60] as const;
export const DEFAULT_MINUTES = 30;
const WITH_MAX = 200;
const LOCATION_MAX = 300;
const LINK_MAX = 500;

/** The booking form as it's being filled in. */
export interface BookingDraft {
  /** Only asked for a new appointment from the Appointments tab. */
  patientId: string;
  /** A name from the doctors list, or SOMEONE_ELSE. */
  doctor: string;
  otherDoctor: string;
  /** The clinic's day, "YYYY-MM-DD". */
  day: string;
  /** The chosen slot's start (ISO), from the day's availability. */
  slot: string | null;
  /** An exact time typed instead of a slot, for exceptions. */
  exact: boolean;
  /** "HH:mm" on the clinic's clock. */
  exactTime: string;
  minutes: number;
  kind: AppointmentKind;
  location: string;
  videoUrl: string;
  note: string;
}

export type BookingField = 'patient' | 'doctor' | 'when' | 'location' | 'videoUrl' | 'note';
export type BookingErrors = Partial<Record<BookingField, string>>;

/**
 * Where the form starts. Moving: as the appointment is. Answering a request: on the first
 * day the patient would like that's still ahead. Otherwise the first open day.
 */
export function startingDraft(
  from: { appointment?: Appointment | null; preferred?: readonly Date[]; patientId?: string },
  now: Date,
  zone: string,
): BookingDraft {
  const base: BookingDraft = {
    patientId: from.patientId ?? '',
    doctor: '',
    otherDoctor: '',
    day: firstOpenDay(now, zone),
    slot: null,
    exact: false,
    exactTime: '',
    minutes: DEFAULT_MINUTES,
    kind: 'in_person',
    location: '',
    videoUrl: '',
    note: '',
  };
  const a = from.appointment;
  if (a) {
    const minutes = Math.round((a.end.getTime() - a.start.getTime()) / 60_000);
    return {
      ...base,
      patientId: a.patientId,
      doctor: a.withWhom ?? '',
      day: dayIn(a.start, zone),
      slot: a.start.toISOString(),
      minutes: (MINUTE_CHOICES as readonly number[]).includes(minutes) ? minutes : DEFAULT_MINUTES,
      kind: a.kind,
      location: a.location ?? '',
      videoUrl: a.videoUrl ?? '',
    };
  }
  const ahead = from.preferred?.find(
    (t) => t.getTime() > now.getTime() && !isWeekend(dayIn(t, zone)),
  );
  return ahead ? { ...base, day: dayIn(ahead, zone) } : base;
}

/** Who it's with, as typed or chosen. */
export function doctorOf(draft: Pick<BookingDraft, 'doctor' | 'otherDoctor'>): string {
  return (draft.doctor === SOMEONE_ELSE ? draft.otherDoctor : draft.doctor).trim();
}

/** When it starts: the slot, or the exact time typed. Null until there is one. */
export function startOf(
  draft: Pick<BookingDraft, 'day' | 'slot' | 'exact' | 'exactTime'>,
  zone: string,
): Date | null {
  if (draft.exact) return draft.exactTime ? zonedTime(draft.day, draft.exactTime, zone) : null;
  return draft.slot ? new Date(draft.slot) : null;
}

export type BookingCheck =
  { ok: true; booking: Booking; note: string | null } | { ok: false; errors: BookingErrors };

/** What's wrong, section by section, or the booking to send. */
export function checkDraft(
  draft: BookingDraft,
  zone: string,
  now: Date,
  { needsPatient }: { needsPatient: boolean },
): BookingCheck {
  const errors: BookingErrors = {};
  if (needsPatient && !draft.patientId) errors.patient = 'Choose the patient.';
  const withWhom = doctorOf(draft);
  if (!withWhom) errors.doctor = 'Choose who it’s with.';
  else if (withWhom.length > WITH_MAX) errors.doctor = `At most ${WITH_MAX} characters.`;
  const start = startOf(draft, zone);
  if (!start) errors.when = draft.exact ? 'Type the time.' : 'Choose a time.';
  else if (start.getTime() < now.getTime()) errors.when = 'That time has passed.';
  const location = draft.location.trim();
  const videoUrl = draft.videoUrl.trim();
  if (draft.kind === 'in_person' && location.length > LOCATION_MAX) {
    errors.location = `At most ${LOCATION_MAX} characters.`;
  }
  if (draft.kind === 'video') {
    if (!videoUrl) errors.videoUrl = 'Add the link, or create one.';
    else if (!/^https:\/\/\S+$/.test(videoUrl)) errors.videoUrl = 'A link starting https://';
    else if (videoUrl.length > LINK_MAX) errors.videoUrl = `At most ${LINK_MAX} characters.`;
  }
  const note = draft.note.trim();
  if (note.length > NOTE_MAX_LENGTH) errors.note = `At most ${NOTE_MAX_LENGTH} characters.`;
  if (Object.keys(errors).length > 0 || !start) return { ok: false, errors };
  return {
    ok: true,
    booking: {
      start,
      minutes: draft.minutes,
      kind: draft.kind,
      withWhom,
      location: draft.kind === 'in_person' ? location || null : null,
      videoUrl: draft.kind === 'video' ? videoUrl : null,
    },
    note: note || null,
  };
}

const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/**
 * A free video room on Jitsi Meet, named so it can't be guessed: 12 random URL-safe
 * characters (72 bits). No account is needed, for the clinic or the patient.
 */
export function newVideoLink(
  random: (count: number) => Uint8Array = (count) => crypto.getRandomValues(new Uint8Array(count)),
): string {
  const bytes = random(12);
  const name = Array.from(bytes, (b) => URL_SAFE[b % 64]).join('');
  return `https://meet.jit.si/MedNova-${name}`;
}

/** "Maria" from "Maria Alvarez": how the form addresses the patient. */
export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/** "Maria A.": a taken slot's patient, short enough for the grid. */
export function shortName(fullName: string): string {
  const [first = fullName, ...rest] = fullName.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]}.` : first;
}
