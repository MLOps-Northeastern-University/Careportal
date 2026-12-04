import { describe, expect, it } from 'vitest';
import {
  checkInHref,
  checkInMoment,
  describeCheckIn,
  describeTrigger,
  movementAnswer,
  reportedFall,
  unseen,
  type AnsweredCheckIn,
} from './checkIn';

const base: AnsweredCheckIn = {
  id: 'c1',
  patientId: 'p1',
  patientName: 'Maria Alvarez',
  answeredAt: new Date('2026-12-03T15:07:00Z'),
  periodStart: new Date('2026-12-03T14:00:00Z'),
  trigger: 'care_team_request',
  kinesia: -1,
  tremor: 2,
  asleep: false,
  answers: [
    { id: 'kinesia', question: 'How was your movement?', answer: 'Slight akinesia' },
    { id: 'tremor', question: 'Any shaking?', answer: 'Severe' },
    { id: 'freezing', question: 'Freezing?', answer: 'No' },
    { id: 'fall', question: 'Did you fall?', answer: 'Yes' },
  ],
  model: null,
};

describe('a check-in in words', () => {
  it('says how they moved, their tremor, and a fall or freezing, in one line', () => {
    expect(describeCheckIn(base)).toBe('Slight akinesia (OFF) · severe tremor · fell');
    expect(reportedFall(base)).toBe(true);
    expect(movementAnswer({ ...base, kinesia: 0 })).toBe('Moving well (ON)');
    expect(movementAnswer({ ...base, kinesia: 2 })).toBe('Discomforting dyskinesia');
    expect(movementAnswer({ ...base, asleep: true, kinesia: null })).toBe('Asleep');
    expect(
      describeCheckIn({ ...base, kinesia: null, tremor: null, asleep: null, answers: [] }),
    ).toBe('Answered a check-in');
    expect(describeTrigger('care_team_request')).toBe('Asked by the care team');
    expect(describeTrigger('prompt')).toBe('Asked by the app');
  });

  it('opens on the middle of the hour it is about, from a link to the patient', () => {
    expect(checkInMoment(base)).toEqual(new Date('2026-12-03T14:30:00Z'));
    expect(checkInMoment({ ...base, periodStart: null })).toEqual(base.answeredAt);
    expect(checkInHref(base)).toBe('/patients/p1?checkIn=c1#check-ins');
  });

  it('counts as new only what was answered after the newest one seen', () => {
    const older = { ...base, id: 'c0', answeredAt: new Date('2026-12-03T12:00:00Z') };
    expect(unseen([base, older], '').map((c) => c.id)).toEqual(['c1', 'c0']);
    expect(unseen([base, older], older.answeredAt.toISOString()).map((c) => c.id)).toEqual(['c1']);
    expect(unseen([base, older], base.answeredAt.toISOString())).toEqual([]);
  });
});
