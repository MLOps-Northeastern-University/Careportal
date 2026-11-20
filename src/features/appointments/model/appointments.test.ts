import { describe, expect, it } from 'vitest';
import {
  bookingDraft,
  checkBooking,
  groupByDay,
  isBookable,
  isUpcoming,
  toInputs,
  type Appointment,
  type BookingDraft,
} from './appointments';

const NOW = new Date(2026, 9, 21, 11, 0);

const draft = (change: Partial<BookingDraft> = {}): BookingDraft => ({
  date: '2026-10-24',
  time: '09:30',
  minutes: '30',
  kind: 'in_person',
  withWhom: '',
  location: '',
  videoUrl: '',
  note: '',
  ...change,
});

const appointment = (start: Date, change: Partial<Appointment> = {}): Appointment => ({
  id: 'apt_1',
  patientId: 'p',
  patientName: 'Maria Alvarez',
  start,
  end: new Date(start.getTime() + 45 * 60_000),
  kind: 'in_person',
  withWhom: null,
  location: 'Room 4',
  videoUrl: null,
  status: 'confirmed',
  requestId: null,
  ...change,
});

describe('checking a booking', () => {
  it('turns the form into a booking in the browser’s time, empty fields left to the Backend', () => {
    const check = checkBooking(draft({ note: '  Bring your medicine list. ' }), NOW);
    expect(check).toEqual({
      ok: true,
      booking: {
        start: new Date(2026, 9, 24, 9, 30),
        minutes: 30,
        kind: 'in_person',
        withWhom: null,
        location: null,
        videoUrl: null,
      },
      note: 'Bring your medicine list.',
    });
  });

  it('needs a date and a time ahead, and a sensible length', () => {
    const empty = checkBooking(draft({ date: '', time: '', minutes: '5' }), NOW);
    expect(empty).toEqual({
      ok: false,
      errors: {
        date: 'Choose a date.',
        time: 'Choose a time.',
        minutes: 'Between 10 minutes and 4 hours.',
      },
    });
    const past = checkBooking(draft({ date: '2026-10-21', time: '10:00' }), NOW);
    expect(past).toEqual({ ok: false, errors: { time: 'That time has passed.' } });
  });

  it('needs a video call’s https link, and keeps only the place or the link', () => {
    expect(checkBooking(draft({ kind: 'video' }), NOW)).toMatchObject({
      ok: false,
      errors: { videoUrl: 'Add the link the patient joins with.' },
    });
    expect(
      checkBooking(draft({ kind: 'video', videoUrl: 'meet.example.org/x' }), NOW),
    ).toMatchObject({
      ok: false,
      errors: { videoUrl: 'A link starting https://' },
    });
    const video = checkBooking(
      draft({ kind: 'video', videoUrl: ' https://meet.example.org/x ', location: 'Room 4' }),
      NOW,
    );
    expect(video).toMatchObject({
      ok: true,
      booking: { kind: 'video', videoUrl: 'https://meet.example.org/x', location: null },
    });
    const inPerson = checkBooking(draft({ location: 'Room 4', videoUrl: 'https://x.org' }), NOW);
    expect(inPerson).toMatchObject({ ok: true, booking: { location: 'Room 4', videoUrl: null } });
  });

  it('keeps to the Backend’s lengths', () => {
    const long = checkBooking(
      draft({
        withWhom: 'x'.repeat(201),
        location: 'x'.repeat(301),
        note: 'x'.repeat(501),
      }),
      NOW,
    );
    expect(long).toEqual({
      ok: false,
      errors: {
        withWhom: 'At most 200 characters.',
        location: 'At most 300 characters.',
        note: 'At most 500 characters.',
      },
    });
    const link = `https://${'x'.repeat(500)}`;
    expect(checkBooking(draft({ kind: 'video', videoUrl: link }), NOW)).toMatchObject({
      errors: { videoUrl: 'At most 500 characters.' },
    });
    expect(checkBooking(draft({ date: 'not-a-date' }), NOW)).toMatchObject({
      errors: { date: 'That isn’t a date.' },
    });
  });
});

describe('a new form', () => {
  it('starts at the patient’s first preferred time still ahead', () => {
    const passed = new Date(2026, 9, 20, 9, 0);
    const ahead = new Date(2026, 9, 23, 14, 0);
    expect(bookingDraft({ preferred: [passed, ahead] }, NOW)).toMatchObject({
      date: '2026-10-23',
      time: '14:00',
      minutes: '30',
      kind: 'in_person',
    });
    expect(bookingDraft({ preferred: [passed] }, NOW)).toMatchObject({ date: '', time: '' });
  });

  it('starts as the appointment being moved is', () => {
    const a = appointment(new Date(2026, 9, 22, 8, 5), {
      kind: 'video',
      location: null,
      videoUrl: 'https://meet.example.org/x',
      withWhom: 'Dr Ruiz',
    });
    expect(bookingDraft({ appointment: a }, NOW)).toEqual({
      date: '2026-10-22',
      time: '08:05',
      minutes: '45',
      kind: 'video',
      withWhom: 'Dr Ruiz',
      location: '',
      videoUrl: 'https://meet.example.org/x',
      note: '',
    });
    expect(toInputs(new Date(2026, 0, 5, 7, 3))).toEqual({ date: '2026-01-05', time: '07:03' });
  });
});

describe('the schedule', () => {
  it('groups appointments by day, soonest first', () => {
    const late = appointment(new Date(2026, 9, 22, 15, 0), { id: 'b' });
    const early = appointment(new Date(2026, 9, 22, 9, 0), { id: 'a' });
    const next = appointment(new Date(2026, 9, 23, 9, 0), { id: 'c' });
    const days = groupByDay([next, late, early]);
    expect(days.map((d) => d.day)).toEqual([new Date(2026, 9, 22), new Date(2026, 9, 23)]);
    expect(days[0]?.appointments.map((a) => a.id)).toEqual(['a', 'b']);
  });

  it('counts what’s confirmed and not over as still to come, and books appointment requests only', () => {
    expect(isUpcoming(appointment(new Date(2026, 9, 21, 10, 30)), NOW)).toBe(true);
    expect(isUpcoming(appointment(new Date(2026, 9, 21, 9, 0)), NOW)).toBe(false);
    expect(isUpcoming(appointment(new Date(2026, 9, 22), { status: 'cancelled' }), NOW)).toBe(
      false,
    );
    expect(isBookable({ type: 'urgent_appointment' })).toBe(true);
    expect(isBookable({ type: 'call_back' })).toBe(false);
  });
});
