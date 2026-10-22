import { describe, expect, it } from 'vitest';
import {
  checkInvite,
  checkSettings,
  describeAction,
  nextRolloutStep,
  rolloutCandidates,
} from './admin';

describe('checkInvite', () => {
  it('accepts a hospital email, lower-cased, with a name and role', () => {
    expect(
      checkInvite({
        email: ' New.Nurse@MedNova-Hospital.org ',
        displayName: ' Ada Obi ',
        role: 'nurse',
      }),
    ).toEqual({
      ok: true,
      invite: { email: 'new.nurse@mednova-hospital.org', displayName: 'Ada Obi', role: 'nurse' },
    });
  });

  it('refuses a personal email, and asks for a name and role', () => {
    expect(checkInvite({ email: 'ada@gmail.com', displayName: '', role: '' })).toEqual({
      ok: false,
      errors: {
        email: 'Use their hospital email address.',
        displayName: 'Enter their name as colleagues know it.',
        role: 'Choose a role.',
      },
    });
  });
});

describe('rollouts', () => {
  it('widen from 10% to half, then make the version live', () => {
    expect(nextRolloutStep(0.1)).toBe(0.5);
    expect(nextRolloutStep(0.5)).toBe(1);
    expect(nextRolloutStep(0.25)).toBe(0.5);
  });

  it('offer only versions newer than the live one', () => {
    expect(
      rolloutCandidates({ availableVersions: ['3.3.0', '3.2.0', '3.1.2'], liveVersion: '3.2.0' }),
    ).toEqual(['3.3.0']);
    expect(
      rolloutCandidates({ availableVersions: ['1.4.1', '1.4.0'], liveVersion: '1.4.1' }),
    ).toEqual([]);
  });
});

describe('describeAction', () => {
  it('names known actions, and shows unknown ones as they are', () => {
    expect(describeAction('patient.viewed')).toBe('Opened a patient');
    expect(describeAction('rating.recorded')).toBe('rating.recorded');
  });
});

describe('checkSettings', () => {
  const thresholds = {
    offHoursIncrease: '1',
    dyskinesiaHours: '2',
    missedDoseShare: '20',
    lowWearShare: '60',
  };

  it("returns the clinic's settings, with shares as fractions", () => {
    expect(
      checkSettings({
        clinicName: ' Movement Disorders ',
        defaultMonitoringDays: '45',
        thresholds,
      }),
    ).toEqual({
      ok: true,
      update: {
        clinicName: 'Movement Disorders',
        defaultMonitoringDays: 45,
        defaultAlertThresholds: {
          offHoursIncrease: 1,
          dyskinesiaHours: 2,
          missedDoseShare: 0.2,
          lowWearShare: 0.6,
        },
      },
    });
  });

  it('checks the name, the days and every threshold', () => {
    expect(
      checkSettings({
        clinicName: '',
        defaultMonitoringDays: '120',
        thresholds: { ...thresholds, lowWearShare: '0' },
      }),
    ).toEqual({
      ok: false,
      errors: {
        clinicName: "Enter the clinic's name.",
        defaultMonitoringDays: 'Enter 1 to 90 days.',
        lowWearShare: 'Enter 10 to 100 percent.',
      },
    });
  });
});
