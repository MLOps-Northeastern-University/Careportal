import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { fakeClinic } from '@/mocks/fakeClinic';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { clockIn, isWeekend, zonedTime } from '../model/clinicTime';
import { CLINIC, fakeAppointments } from './fakeAppointments';

/*
 * The fake Backend's appointment endpoints, behaving like app/routers/staff_appointments.py
 * on the Backend (Sam's branch, b5c4b67): same paths, validation, errors and order, including
 * the refusal to double-book someone and the day's free slots.
 */

type StaffAppointment = BackendSchemas['StaffAppointment'];
type StaffRequest = BackendSchemas['StaffRequest'];

const NOT_FOUND = 'No patient with this ID.';
const BOOKABLE = ['appointment', 'urgent_appointment'];
const KINDS = ['in_person', 'video'] as const;
const ANSWERS = ['scheduled', 'called_back', 'closed'] as const;
const BOOKING_FIELDS = ['start', 'minutes', 'type', 'with_whom', 'location', 'video_url'];
const PAST_SLACK_MS = 5 * 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LINK = /^https?:\/\//;

const trimmed = (value: unknown) =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

/** A datetime with a time zone, as pydantic's AwareDatetime takes it. */
function awareTime(value: unknown, loc: (string | number)[], check: IssueList): Date | null {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    check.issues.push({
      loc: ['body', ...loc],
      msg: value === undefined ? 'Field required' : 'Input should be a valid datetime',
      type: value === undefined ? 'missing' : 'datetime_from_date_parsing',
    });
    return null;
  }
  if (!/(Z|[+-]\d\d:?\d\d)$/.test(value)) {
    check.issues.push({
      loc: ['body', ...loc],
      msg: 'Input should have timezone info',
      type: 'timezone_aware',
    });
    return null;
  }
  return new Date(value);
}

/** AppointmentIn: the fields of a booking, checked; null when there were issues. */
function readBooking(body: unknown, loc: (string | number)[], check: IssueList) {
  if (!check.object(body, loc)) return null;
  const before = check.issues.length;
  check.onlyKnown(body, BOOKING_FIELDS);
  const start = awareTime(body.start, [...loc, 'start'], check);
  const minutes = body.minutes ?? 30;
  check.integer(minutes, [...loc, 'minutes'], { min: 10, max: 240 });
  const type = body.type ?? 'in_person';
  check.oneOf(type, [...loc, 'type'], KINDS);
  for (const [field, max] of [
    ['with_whom', 200],
    ['location', 300],
    ['video_url', 500],
  ] as const) {
    if (body[field] !== undefined && body[field] !== null) {
      check.string(body[field], [...loc, field], { min: 0, max });
    }
  }
  if (check.issues.length > before || !start) return null;
  const videoUrl = trimmed(body.video_url);
  if (type === 'video' && (!videoUrl || !LINK.test(videoUrl))) {
    check.issues.push({
      loc: ['body', ...loc],
      msg: 'Value error, A video appointment needs its link (https://...).',
      type: 'value_error',
    });
    return null;
  }
  return {
    start,
    minutes: minutes as number,
    type: type as StaffAppointment['type'],
    withWhom: trimmed(body.with_whom),
    location: trimmed(body.location),
    videoUrl,
  };
}

type Booking = NonNullable<ReturnType<typeof readBooking>>;

function bookFor(
  patientId: string,
  patientName: string,
  booking: Booking,
  staffName: string,
  requestId: string | null = null,
): StaffAppointment {
  return {
    appointment_id: fakeAppointments.nextAppointmentId(),
    patient_id: patientId,
    patient_name: patientName,
    start: booking.start.toISOString(),
    end: new Date(booking.start.getTime() + booking.minutes * 60_000).toISOString(),
    type: booking.type,
    with_whom: booking.withWhom ?? staffName,
    location: booking.type === 'video' ? null : (booking.location ?? fakeClinic.get().clinic_name),
    video_url: booking.type === 'video' ? booking.videoUrl : null,
    status: 'confirmed',
    request_id: requestId,
  };
}

/** The patient, or the error to send: 422 for a bad id, 404 for an unknown one. */
function findPatient(patientId: string) {
  const badId = invalidUuid(patientId, 'patient_id');
  if (badId) return badId;
  const patient = fakePatientsDb.find(patientId);
  return patient ?? apiError(404, NOT_FOUND);
}

const samePerson = (a: string | null | undefined, b: string) =>
  (a ?? '').trim().toLowerCase() === b.trim().toLowerCase();

/** 409 when `withWhom` already has a confirmed appointment overlapping start to end. */
function clash(withWhom: string | null, start: Date, end: Date, ignore?: string) {
  if (!withWhom) return null;
  const other = fakeAppointments
    .appointments()
    .find(
      (a) =>
        a.status === 'confirmed' &&
        a.appointment_id !== ignore &&
        samePerson(a.with_whom, withWhom) &&
        new Date(a.start) < end &&
        new Date(a.end) > start,
    );
  if (!other) return null;
  const span = `${clockIn(new Date(other.start), CLINIC.zone)} to ${clockIn(new Date(other.end), CLINIC.zone)}`;
  return apiError(
    409,
    `${withWhom} already has an appointment from ${span} with ${other.patient_name}.`,
  );
}

/** The clash for a booking, made the way bookFor makes it. */
function bookingClash(booking: Booking, staffName: string, ignore?: string) {
  const end = new Date(booking.start.getTime() + booking.minutes * 60_000);
  return clash(booking.withWhom ?? staffName, booking.start, end, ignore);
}

/** Booking needs a patient whose app can still show it. */
function cannotBook(status: string) {
  return status === 'ended' ? apiError(409, 'Monitoring has ended for this patient.') : null;
}

function inThePast(start: Date) {
  return start.getTime() < Date.now() - PAST_SLACK_MS
    ? apiError(422, 'That time has passed. Choose a time ahead.')
    : null;
}

const urgentThenOldest = (a: StaffRequest, b: StaffRequest) =>
  Number(a.type !== 'urgent_appointment') - Number(b.type !== 'urgent_appointment') ||
  a.created_at.localeCompare(b.created_at);

const openThenNewest = (a: StaffRequest, b: StaffRequest) =>
  Number(a.status !== 'open') - Number(b.status !== 'open') ||
  b.created_at.localeCompare(a.created_at);

const bySoonest = (a: StaffAppointment, b: StaffAppointment) => a.start.localeCompare(b.start);

const waitingRequests = http.get(apiUrl('/v1/staff/appointment-requests'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const status = new URL(request.url).searchParams.get('status') ?? 'open';
  const check = new IssueList();
  check.oneOf(status, ['query', 'status'], ['open', 'scheduled', 'closed', 'all']);
  if (check.issues.length > 0) return validationFailed(check.issues);
  const list: BackendSchemas['StaffRequestList'] = {
    requests: fakeAppointments
      .requests()
      .filter((r) => BOOKABLE.includes(r.type) && (status === 'all' || r.status === status))
      // Archived patients are left out of the queue, as are any deleted since.
      .filter((r) => {
        const patient = fakePatientsDb.find(r.patient_id);
        return patient !== undefined && !patient.archived_at;
      })
      .sort(urgentThenOldest),
  };
  return HttpResponse.json(list);
});

const patientRequests = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/requests'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;
    const list: BackendSchemas['StaffRequestList'] = {
      requests: fakeAppointments
        .requests()
        .filter((r) => r.patient_id === patient.id)
        .sort(openThenNewest),
    };
    return HttpResponse.json(list);
  },
);

const answerRequest = http.post<{ patientId: string; requestId: string }>(
  apiUrl('/v1/staff/patients/:patientId/requests/:requestId/answer'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;

    const body = (await readJson(request)) as Record<string, unknown> | undefined;
    const check = new IssueList();
    if (!check.object(body, [])) return validationFailed(check.issues);
    check.onlyKnown(body, ['status', 'note', 'appointment']);
    check.oneOf(body.status, ['status'], ANSWERS);
    if (body.note !== undefined && body.note !== null) {
      check.string(body.note, ['note'], { min: 0, max: 500 });
    }
    const hasAppointment = body.appointment !== undefined && body.appointment !== null;
    const booking = hasAppointment ? readBooking(body.appointment, ['appointment'], check) : null;
    if (check.issues.length > 0) return validationFailed(check.issues);
    if (body.status === 'scheduled' && !hasAppointment) {
      return validationFailed([
        {
          loc: ['body'],
          msg: 'Value error, Booking it needs the appointment: its start, and how and where.',
          type: 'value_error',
        },
      ]);
    }
    if (body.status !== 'scheduled' && hasAppointment) {
      return validationFailed([
        {
          loc: ['body'],
          msg: 'Value error, Only a scheduled answer books an appointment.',
          type: 'value_error',
        },
      ]);
    }

    const found = fakeAppointments
      .requests()
      .find((r) => r.request_id === params.requestId && r.patient_id === patient.id);
    if (!found) return apiError(404, 'No such request for this patient.');
    if (found.status !== 'open') return apiError(409, 'This request has been answered already.');
    if (body.status === 'scheduled' && !BOOKABLE.includes(found.type)) {
      return apiError(422, "A call back request isn't booked as an appointment.");
    }
    if (body.status === 'called_back' && found.type !== 'call_back') {
      return apiError(422, 'Only a call back request is answered with a call back.');
    }

    let appointment: StaffAppointment | null = null;
    if (booking) {
      const blocked =
        cannotBook(patient.status) ??
        inThePast(booking.start) ??
        bookingClash(booking, staff.displayName);
      if (blocked) return blocked;
      appointment = bookFor(
        patient.id,
        patient.full_name,
        booking,
        staff.displayName,
        found.request_id,
      );
      fakeAppointments.putAppointment(appointment);
    }
    const answered: StaffRequest = {
      ...found,
      status: body.status as StaffRequest['status'],
      note: trimmed(body.note),
      updated_at: new Date().toISOString(),
      appointment,
    };
    fakeAppointments.putRequest(answered);
    fakeAudit.record(staff, 'request.answered', { patientId: patient.id });
    return HttpResponse.json(answered);
  },
);

const schedule = http.get(apiUrl('/v1/staff/appointments'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const query = new URL(request.url).searchParams;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const start = query.has('start') ? new Date(query.get('start') ?? '') : today;
  const end = query.has('end')
    ? new Date(query.get('end') ?? '')
    : new Date(start.getTime() + 14 * DAY_MS);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return validationFailed([
      {
        loc: ['query', 'start'],
        msg: 'Input should be a valid datetime',
        type: 'datetime_from_date_parsing',
      },
    ]);
  }
  if (end <= start) return apiError(422, 'end must be after start.');
  const withCancelled = query.get('include_cancelled') === 'true';
  const list: BackendSchemas['StaffAppointmentList'] = {
    appointments: fakeAppointments
      .appointments()
      .filter((a) => {
        const t = new Date(a.start);
        return t >= start && t < end && (withCancelled || a.status === 'confirmed');
      })
      .sort(bySoonest),
  };
  return HttpResponse.json(list);
});

const patientAppointments = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/appointments'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;
    const list: BackendSchemas['StaffAppointmentList'] = {
      appointments: fakeAppointments
        .appointments()
        .filter((a) => a.patient_id === patient.id)
        .sort(bySoonest),
    };
    return HttpResponse.json(list);
  },
);

const newAppointment = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/appointments'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const patient = findPatient(params.patientId);
    if (patient instanceof Response) return patient;
    const check = new IssueList();
    const booking = readBooking(await readJson(request), [], check);
    if (!booking) return validationFailed(check.issues);
    const blocked =
      cannotBook(patient.status) ??
      inThePast(booking.start) ??
      bookingClash(booking, staff.displayName);
    if (blocked) return blocked;
    const made = bookFor(patient.id, patient.full_name, booking, staff.displayName);
    fakeAppointments.putAppointment(made);
    return HttpResponse.json(made, { status: 201 });
  },
);

/** The appointment, or the error to send. */
function ownAppointment(patientId: string, appointmentId: string) {
  const patient = findPatient(patientId);
  if (patient instanceof Response) return { error: patient };
  const found = fakeAppointments
    .appointments()
    .find((a) => a.appointment_id === appointmentId && a.patient_id === patient.id);
  if (!found) return { error: apiError(404, 'No such appointment for this patient.') };
  return { patient, found };
}

const changeAppointment = http.patch<{ patientId: string; appointmentId: string }>(
  apiUrl('/v1/staff/patients/:patientId/appointments/:appointmentId'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const own = ownAppointment(params.patientId, params.appointmentId);
    if (own.error) return own.error;
    const { patient, found } = own;

    const body = (await readJson(request)) as Record<string, unknown> | undefined;
    const check = new IssueList();
    if (!check.object(body, [])) return validationFailed(check.issues);
    check.onlyKnown(body, BOOKING_FIELDS);
    const start = body.start === undefined ? null : awareTime(body.start, ['start'], check);
    if (body.minutes !== undefined) check.integer(body.minutes, ['minutes'], { min: 10, max: 240 });
    if (body.type !== undefined) check.oneOf(body.type, ['type'], KINDS);
    if (check.issues.length > 0) return validationFailed(check.issues);

    if (found.status === 'cancelled') {
      return apiError(409, 'This appointment was cancelled. Book a new one instead.');
    }
    const blocked = cannotBook(patient.status) ?? (start ? inThePast(start) : null);
    if (blocked) return blocked;
    const oldStart = new Date(found.start);
    const minutes =
      (body.minutes as number | undefined) ??
      Math.round((new Date(found.end).getTime() - oldStart.getTime()) / 60_000);
    const newStart = start ?? oldStart;
    const kind = (body.type as StaffAppointment['type'] | undefined) ?? found.type;
    const changed: StaffAppointment = {
      ...found,
      start: newStart.toISOString(),
      end: new Date(newStart.getTime() + minutes * 60_000).toISOString(),
      with_whom: trimmed(body.with_whom) ?? found.with_whom,
    };
    if (kind === 'video') {
      const url = 'video_url' in body ? trimmed(body.video_url) : found.video_url;
      if (!url || !LINK.test(url)) {
        return apiError(422, 'A video appointment needs its link (https://...).');
      }
      Object.assign(changed, { type: 'video', video_url: url, location: null });
    } else {
      const place = 'location' in body ? trimmed(body.location) : found.location;
      Object.assign(changed, {
        type: 'in_person',
        video_url: null,
        location: place ?? fakeClinic.get().clinic_name,
      });
    }
    const clashing = clash(
      changed.with_whom,
      new Date(changed.start),
      new Date(changed.end),
      changed.appointment_id,
    );
    if (clashing) return clashing;
    fakeAppointments.putAppointment(changed);
    return HttpResponse.json(changed);
  },
);

const cancelAppointment = http.post<{ patientId: string; appointmentId: string }>(
  apiUrl('/v1/staff/patients/:patientId/appointments/:appointmentId/cancel'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const own = ownAppointment(params.patientId, params.appointmentId);
    if (own.error) return own.error;
    const cancelled: StaffAppointment = { ...own.found, status: 'cancelled' };
    fakeAppointments.putAppointment(cancelled);
    return HttpResponse.json(cancelled);
  },
);

const availability = http.get(apiUrl('/v1/staff/availability'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const query = new URL(request.url).searchParams;
  const day = query.get('day') ?? '';
  const check = new IssueList();
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(day)) {
    check.issues.push({
      loc: ['query', 'day'],
      msg: day ? 'Input should be a valid date' : 'Field required',
      type: day ? 'date_from_datetime_parsing' : 'missing',
    });
  }
  const minutes = query.has('minutes') ? Number(query.get('minutes')) : 30;
  check.integer(minutes, ['query', 'minutes'], { min: 10, max: 240 });
  if (check.issues.length > 0) return validationFailed(check.issues);
  const withWhom = query.get('with_whom');
  const ignore = query.get('ignore') ?? undefined;
  const open = !isWeekend(day);
  const slots: BackendSchemas['Slot'][] = [];
  if (open) {
    const close = zonedTime(day, CLINIC.closes, CLINIC.zone).getTime();
    const taken = fakeAppointments
      .appointments()
      .filter(
        (a) =>
          a.status === 'confirmed' &&
          a.appointment_id !== ignore &&
          (!withWhom || samePerson(a.with_whom, withWhom)),
      );
    for (
      let at = zonedTime(day, CLINIC.opens, CLINIC.zone).getTime();
      at + minutes * 60_000 <= close;
      at += CLINIC.slotMinutes * 60_000
    ) {
      const end = at + minutes * 60_000;
      const other = taken.find(
        (a) => new Date(a.start).getTime() < end && new Date(a.end).getTime() > at,
      );
      slots.push({
        start: new Date(at).toISOString(),
        end: new Date(end).toISOString(),
        free: !other && at > Date.now(),
        patient_name: other?.patient_name ?? null,
        appointment_id: other?.appointment_id ?? null,
      });
    }
  }
  const body: BackendSchemas['Availability'] = {
    day,
    with_whom: withWhom,
    timezone: CLINIC.zone,
    open,
    opens: CLINIC.opens,
    closes: CLINIC.closes,
    slot_minutes: CLINIC.slotMinutes,
    slots,
  };
  return HttpResponse.json(body);
});

const doctors = http.get(apiUrl('/v1/staff/doctors'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const names = new Map<string, string>();
  const keep = (name: string | null | undefined) => {
    if (name?.trim()) names.set(name.trim().toLowerCase(), name.trim());
  };
  fakeAppointments.appointments().forEach((a) => keep(a.with_whom));
  if (staff.role === 'doctor') keep(staff.displayName);
  const list: BackendSchemas['DoctorList'] = {
    doctors: [...names.values()].sort((a, b) => a.localeCompare(b)),
  };
  return HttpResponse.json(list);
});

export const appointmentHandlers = [
  availability,
  doctors,
  waitingRequests,
  patientRequests,
  answerRequest,
  schedule,
  patientAppointments,
  newAppointment,
  changeAppointment,
  cancelAppointment,
];

/** Back to the seed requests and appointments. */
export function resetAppointmentData() {
  fakeAppointments.reset();
}
