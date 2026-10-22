import { describe, expect, it } from 'vitest';
import { describeAgeAndSex, describeStatus } from './patient';

describe('describeStatus', () => {
  it.each([
    [{ status: 'pending', codeExpired: false }, 'Waiting to enroll'],
    [{ status: 'pending', codeExpired: true }, 'Enrollment code expired'],
    [{ status: 'active', codeExpired: false }, 'Monitoring active'],
    [{ status: 'ended', codeExpired: false }, 'Monitoring ended'],
  ] as const)('%o → %s', (patient, text) => {
    expect(describeStatus(patient)).toBe(text);
  });
});

describe('describeAgeAndSex', () => {
  it('combines age and sex', () => {
    expect(describeAgeAndSex({ age: 68, sex: 'female' })).toBe('68 F');
    expect(describeAgeAndSex({ age: 71, sex: 'male' })).toBe('71 M');
  });

  it('shows what it has, and nothing when the Backend sends neither', () => {
    expect(describeAgeAndSex({ age: 60, sex: 'other' })).toBe('60');
    expect(describeAgeAndSex({ sex: 'female' })).toBe('F');
    expect(describeAgeAndSex({})).toBe('');
  });
});
