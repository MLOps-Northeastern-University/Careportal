import { describe, expect, it } from 'vitest';
import { checkNoteText } from './note';
import { concernsRaised, orthostaticDrop } from './visit';
import { checkVisit, draftFromVisit, emptyVisit, parseVisit, type VisitDraft } from './visitForm';
import { changesFor, type VisitInProgress } from './visit';

const now = new Date('2026-10-21T15:00:00Z');
const filled = (change: Partial<VisitDraft>): VisitDraft => ({
  ...emptyVisit(now),
  date: '2026-10-21',
  time: '10:40',
  medicationState: 'off',
  ...change,
});

describe('checkVisit', () => {
  it('needs only the time and whether they were ON or OFF', () => {
    const check = checkVisit(filled({}), now);
    expect(check).toMatchObject({
      ok: true,
      visit: {
        visitedAt: new Date('2026-10-21T10:40:00Z'),
        setting: 'clinic',
        medicationState: 'off',
        updrsPart3Total: null,
        bpLying: null,
        screening: { mood: 'not_asked', sleep: 'not_asked' },
        referrals: [],
      },
    });
  });

  it('says what is missing when ON or OFF is not given', () => {
    expect(checkVisit(filled({ medicationState: '' }), now)).toEqual({
      ok: false,
      errors: { medicationState: 'Say whether they were ON or OFF during the exam.' },
    });
  });

  it('turns what was typed into numbers, dates and choices', () => {
    const check = checkVisit(
      filled({
        lastDoseTime: '07:05',
        updrsPart3Total: '32',
        restTremorScore: '3',
        hoehnYahr: '2.5',
        offHoursPerDay: '3.5',
        fallsSinceLastVisit: '1',
        freezingOfGait: 'yes',
        lyingSystolic: '128',
        lyingDiastolic: '78',
        standingSystolic: '104',
        standingDiastolic: '70',
        plan: '  Fifth dose.  ',
        nextVisitOn: '2026-10-24',
      }),
      now,
    );
    expect(check).toMatchObject({
      ok: true,
      visit: {
        lastDoseAt: new Date('2026-10-21T07:05:00Z'),
        updrsPart3Total: 32,
        restTremorScore: 3,
        hoehnYahr: 2.5,
        offHoursPerDay: 3.5,
        fallsSinceLastVisit: 1,
        freezingOfGait: true,
        bpLying: { systolic: 128, diastolic: 78 },
        bpStanding: { systolic: 104, diastolic: 70 },
        plan: 'Fifth dose.',
        nextVisitOn: '2026-10-24',
      },
    });
  });

  it('keeps every score in its scale', () => {
    const check = checkVisit(
      filled({
        updrsPart3Total: '140',
        mocaScore: '31',
        fallsSinceLastVisit: '-1',
        offHoursPerDay: '25',
      }),
      now,
    );
    expect(check).toEqual({
      ok: false,
      errors: {
        updrsPart3Total: 'Enter 0 to 132.',
        mocaScore: 'Enter 0 to 30.',
        fallsSinceLastVisit: 'Enter 0 to 99.',
        offHoursPerDay: 'Enter 0 to 24 hours.',
      },
    });
  });

  it('checks that the times and readings make sense together', () => {
    expect(checkVisit(filled({ date: '2026-10-22' }), now)).toMatchObject({
      errors: { date: "A visit can't be in the future." },
    });
    expect(checkVisit(filled({ lastDoseTime: '11:00' }), now)).toMatchObject({
      errors: { lastDoseTime: 'The last dose should be before the exam.' },
    });
    expect(
      checkVisit(filled({ offHoursPerDay: '16', dyskinesiaHoursPerDay: '10' }), now),
    ).toMatchObject({
      errors: { dyskinesiaHoursPerDay: 'OFF and dyskinesia time add up to more than a day.' },
    });
    expect(checkVisit(filled({ lyingSystolic: '120' }), now)).toMatchObject({
      errors: { bpLying: 'Enter both numbers: systolic 50 to 260, diastolic 30 to 160.' },
    });
    expect(checkVisit(filled({ lyingSystolic: '80', lyingDiastolic: '90' }), now)).toMatchObject({
      errors: { bpLying: 'Diastolic should be lower than systolic.' },
    });
    expect(checkVisit(filled({ nextVisitOn: '2026-10-01' }), now)).toMatchObject({
      errors: { nextVisitOn: 'The next visit should be after this one.' },
    });
  });
});

describe('orthostaticDrop', () => {
  it('flags a drop of 20 systolic or 10 diastolic on standing', () => {
    expect(
      orthostaticDrop({ systolic: 128, diastolic: 78 }, { systolic: 104, diastolic: 70 }),
    ).toEqual({
      systolicDrop: 24,
      diastolicDrop: 8,
      orthostatic: true,
    });
    expect(
      orthostaticDrop({ systolic: 130, diastolic: 80 }, { systolic: 125, diastolic: 70 })
        ?.orthostatic,
    ).toBe(true);
    expect(
      orthostaticDrop({ systolic: 130, diastolic: 80 }, { systolic: 122, diastolic: 75 })
        ?.orthostatic,
    ).toBe(false);
    expect(orthostaticDrop(null, { systolic: 122, diastolic: 75 })).toBeNull();
  });
});

describe('concernsRaised', () => {
  it('names the topics with a concern, shortly', () => {
    const screening = {
      mood: 'concern',
      psychosis: 'no_concern',
      impulse_control: 'not_asked',
      sleep: 'concern',
      cognition: 'no_concern',
    } as const;
    expect(concernsRaised({ screening })).toEqual(['Mood', 'Sleep']);
  });
});

describe('checkNoteText', () => {
  it('needs some text, within the limit', () => {
    expect(checkNoteText('  ', 5000)).toBe('Write the note first.');
    expect(checkNoteText('x'.repeat(5001), 5000)).toBe('Use at most 5000 characters.');
    expect(checkNoteText('Called Maria.', 5000)).toBeNull();
  });
});

describe('parseVisit', () => {
  it("reads what it can for saving, and leaves out what it can't", () => {
    const { values, errors } = parseVisit(
      filled({ medicationState: '', updrsPart3Total: '140', fallsSinceLastVisit: '2' }),
      now,
    );
    expect(values).toMatchObject({ medicationState: null, fallsSinceLastVisit: 2 });
    expect(values).not.toHaveProperty('updrsPart3Total');
    expect(errors).toEqual({ updrsPart3Total: 'Enter 0 to 132.' });
  });

  it('keeps the note to its limit', () => {
    expect(parseVisit(filled({ note: 'x'.repeat(5001) }), now).errors).toEqual({
      note: 'Use at most 5000 characters.',
    });
  });
});

describe('draftFromVisit', () => {
  it('puts a visit in progress back in the form as it was typed', () => {
    const check = checkVisit(
      filled({ updrsPart3Total: '30', lyingSystolic: '128', lyingDiastolic: '78', note: 'Seen' }),
      now,
    );
    if (!check.ok) throw new Error('fixture');
    const visit: VisitInProgress = {
      ...check.visit,
      id: 'v',
      status: 'in_progress',
      startedAt: now,
      startedByName: 'Nina Patel',
      signedAt: null,
      clinicianName: null,
    };
    expect(draftFromVisit(visit)).toMatchObject({
      date: '2026-10-21',
      time: '10:40',
      medicationState: 'off',
      updrsPart3Total: '30',
      lyingSystolic: '128',
      lyingDiastolic: '78',
      note: 'Seen',
    });
  });
});

describe('changesFor', () => {
  it("drops the doctor's fields from a nurse's changes", () => {
    const changes = { fallsSinceLastVisit: 1, updrsPart3Total: 30, plan: 'More', referrals: [] };
    expect(changesFor('nurse', changes)).toEqual({ fallsSinceLastVisit: 1 });
    expect(changesFor('doctor', changes)).toEqual(changes);
  });
});
