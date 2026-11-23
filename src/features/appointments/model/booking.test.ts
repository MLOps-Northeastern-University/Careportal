import { describe, expect, it } from 'vitest';
import type { Appointment } from './appointments';
import {
  checkDraft,
  doctorOf,
  firstName,
  newVideoLink,
  shortName,
  SOMEONE_ELSE,
  startingDraft,
  startOf,
  type BookingDraft,
} from './booking';

const NY = 'America/New_York';
// Wednesday 21 October 2026, 11:00 in New York
const NOW = new Date('2026-10-21T15:00:00Z');

const draft = (change: Partial<BookingDraft> = {}): BookingDraft => ({
  ...startingDraft({}, NOW, NY),
  doctor: 'Dr Rivera',
  slot: '2026-10-23T14:00:00.000Z',
  ...change,
});

describe('where the form starts', () => {
  it('on the first open day, or the first day they’d like that’s ahead and a weekday', () => {
    expect(startingDraft({}, NOW, NY)).toMatchObject({
      day: '2026-10-21',
      minutes: 30,
      kind: 'in_person',
    });
    const saturday = new Date('2026-10-24T14:00:00Z');
    const passed = new Date('2026-10-20T14:00:00Z');
    const monday = new Date('2026-10-26T13:00:00Z');
    expect(startingDraft({ preferred: [passed, saturday, monday] }, NOW, NY).day).toBe(
      '2026-10-26',
    );
    // From a Saturday, the first open day is Monday
    expect(startingDraft({}, new Date('2026-10-24T15:00:00Z'), NY).day).toBe('2026-10-26');
  });

  it('as the appointment being moved is, its own slot chosen', () => {
    const a: Appointment = {
      id: 'apt_2',
      patientId: 'p',
      patientName: 'Thomas Weber',
      start: new Date('2026-10-22T18:00:00Z'),
      end: new Date('2026-10-22T18:45:00Z'),
      kind: 'video',
      withWhom: 'Dr Ruiz',
      location: null,
      videoUrl: 'https://meet.jit.si/x',
      status: 'confirmed',
      requestId: null,
    };
    expect(startingDraft({ appointment: a }, NOW, NY)).toMatchObject({
      patientId: 'p',
      doctor: 'Dr Ruiz',
      day: '2026-10-22',
      slot: '2026-10-22T18:00:00.000Z',
      minutes: 45,
      kind: 'video',
      videoUrl: 'https://meet.jit.si/x',
    });
    const odd = { ...a, end: new Date('2026-10-22T18:20:00Z') };
    expect(startingDraft({ appointment: odd }, NOW, NY).minutes).toBe(30);
  });
});

describe('checking it', () => {
  it('books the slot with the doctor chosen, empty fields left to the Backend', () => {
    expect(
      checkDraft(draft({ note: '  Bring your diary. ' }), NY, NOW, { needsPatient: false }),
    ).toEqual({
      ok: true,
      booking: {
        start: new Date('2026-10-23T14:00:00.000Z'),
        minutes: 30,
        kind: 'in_person',
        withWhom: 'Dr Rivera',
        location: null,
        videoUrl: null,
      },
      note: 'Bring your diary.',
    });
  });

  it('takes an exact time on the clinic’s clock, and someone else by name', () => {
    const exact = draft({
      exact: true,
      exactTime: '16:45',
      doctor: SOMEONE_ELSE,
      otherDoctor: ' Nurse Kim ',
    });
    expect(startOf(exact, NY)).toEqual(new Date('2026-10-21T20:45:00Z'));
    expect(doctorOf(exact)).toBe('Nurse Kim');
    expect(checkDraft(exact, NY, NOW, { needsPatient: false })).toMatchObject({
      ok: true,
      booking: { withWhom: 'Nurse Kim' },
    });
  });

  it('says what’s missing, section by section', () => {
    const empty = draft({ doctor: SOMEONE_ELSE, otherDoctor: '', slot: null });
    expect(checkDraft(empty, NY, NOW, { needsPatient: true })).toEqual({
      ok: false,
      errors: {
        patient: 'Choose the patient.',
        doctor: 'Choose who it’s with.',
        when: 'Choose a time.',
      },
    });
    expect(checkDraft(draft({ exact: true }), NY, NOW, { needsPatient: false })).toMatchObject({
      errors: { when: 'Type the time.' },
    });
    expect(
      checkDraft(draft({ exact: true, exactTime: '09:00' }), NY, NOW, { needsPatient: false }),
    ).toMatchObject({
      errors: { when: 'That time has passed.' },
    });
  });

  it('needs a video call’s https link, and keeps to the Backend’s lengths', () => {
    expect(checkDraft(draft({ kind: 'video' }), NY, NOW, { needsPatient: false })).toMatchObject({
      errors: { videoUrl: 'Add the link, or create one.' },
    });
    expect(
      checkDraft(draft({ kind: 'video', videoUrl: 'meet.jit.si/x' }), NY, NOW, {
        needsPatient: false,
      }),
    ).toMatchObject({
      errors: { videoUrl: 'A link starting https://' },
    });
    expect(
      checkDraft(draft({ kind: 'video', videoUrl: `https://${'x'.repeat(500)}` }), NY, NOW, {
        needsPatient: false,
      }),
    ).toMatchObject({ errors: { videoUrl: 'At most 500 characters.' } });
    const video = checkDraft(
      draft({ kind: 'video', videoUrl: ' https://meet.jit.si/x ', location: 'Room 4' }),
      NY,
      NOW,
      {
        needsPatient: false,
      },
    );
    expect(video).toMatchObject({
      ok: true,
      booking: { videoUrl: 'https://meet.jit.si/x', location: null },
    });
    const long = draft({
      doctor: SOMEONE_ELSE,
      otherDoctor: 'x'.repeat(201),
      location: 'x'.repeat(301),
      note: 'x'.repeat(501),
    });
    expect(checkDraft(long, NY, NOW, { needsPatient: false })).toEqual({
      ok: false,
      errors: {
        doctor: 'At most 200 characters.',
        location: 'At most 300 characters.',
        note: 'At most 500 characters.',
      },
    });
  });
});

describe('a video room', () => {
  it('is a Jitsi room with 12 random URL-safe characters', () => {
    const link = newVideoLink((count) => Uint8Array.from({ length: count }, (_, i) => i * 5));
    expect(link).toBe('https://meet.jit.si/MedNova-AFKPUZejoty3');
    expect(newVideoLink()).toMatch(/^https:\/\/meet\.jit\.si\/MedNova-[A-Za-z0-9_-]{12}$/);
    expect(newVideoLink()).not.toBe(newVideoLink());
  });
});

describe('names', () => {
  it('shortens a patient’s name for the slots, and finds their first name', () => {
    expect(shortName('Maria Alvarez')).toBe('Maria A.');
    expect(shortName('Ana Maria de Lima')).toBe('Ana L.');
    expect(shortName('Cher')).toBe('Cher');
    expect(firstName('  Helen Brooks')).toBe('Helen');
  });
});
