import { describe, expect, it } from 'vitest';
import { emptyVisit, type VisitDraft } from './visitForm';
import { errorsOnStep, firstStepWithError, monthsAfter, stepSummary } from './visitSteps';

const blank = emptyVisit(new Date('2026-10-21T15:00:00Z'));
const draft = (change: Partial<VisitDraft>): VisitDraft => ({ ...blank, ...change });

describe('stepSummary', () => {
  it('says nothing for a step not started', () => {
    expect(stepSummary('motor', blank)).toBeNull();
    expect(stepSummary('pressure', blank)).toBeNull();
    expect(stepSummary('checks', blank)).toBeNull();
  });

  it('asks for ON or OFF on the first step until it is chosen', () => {
    expect(stepSummary('visit', blank)).toBe('In clinic · ON or OFF?');
    expect(stepSummary('visit', draft({ setting: 'video', medicationState: 'off' }))).toBe(
      'Video · OFF',
    );
  });

  it('sums up each step in a few words', () => {
    expect(
      stepSummary(
        'motor',
        draft({ updrsPart3Total: '32', restTremorScore: '3', hoehnYahr: '2.5' }),
      ),
    ).toBe('Part III 32 · tremor 3 · H&Y 2.5');
    expect(
      stepSummary(
        'daily',
        draft({ offHoursPerDay: '3.5', fallsSinceLastVisit: '1', freezingOfGait: 'yes' }),
      ),
    ).toBe('OFF 3.5 h · 1 fall · freezing');
    expect(stepSummary('pressure', draft({ lyingSystolic: '128', lyingDiastolic: '78' }))).toBe(
      '128/78 → –',
    );
    expect(
      stepSummary(
        'checks',
        draft({
          screening: { ...blank.screening, sleep: 'concern', mood: 'no_concern' },
          referrals: ['physiotherapy'],
        }),
      ),
    ).toBe('2 asked · 1 concern · 1 referral');
    expect(
      stepSummary('plan', draft({ note: 'Seen', plan: 'Fifth dose', nextVisitOn: '2026-11-18' })),
    ).toBe('Note · plan · next visit set');
  });
});

describe('errors and steps', () => {
  const errors = { mocaScore: 'Enter 0 to 30.', updrsPart3Total: 'Enter 0 to 132.' };

  it('finds the first step, in form order, with an error', () => {
    expect(firstStepWithError(errors)).toBe('motor');
    expect(firstStepWithError({})).toBeUndefined();
  });

  it("keeps only a step's own errors", () => {
    expect(errorsOnStep('checks', errors)).toEqual({ mocaScore: 'Enter 0 to 30.' });
    expect(errorsOnStep('plan', errors)).toEqual({});
  });
});

describe('monthsAfter', () => {
  it('counts calendar months, keeping to the end of shorter ones', () => {
    expect(monthsAfter('2026-10-21', 3)).toBe('2027-01-21');
    expect(monthsAfter('2027-01-31', 1)).toBe('2027-02-28');
    expect(monthsAfter('2028-01-31', 1)).toBe('2028-02-29');
    expect(monthsAfter('', 1)).toBe('');
  });
});
