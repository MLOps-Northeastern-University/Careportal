import { describe, expect, it } from 'vitest';
import {
  carePlanDraft,
  checkCarePlan,
  checkDetails,
  detailsDraft,
  minimumMonitoringDays,
  type CarePlan,
} from './carePlan';

const now = new Date('2026-10-21T15:00:00Z');
const maria = {
  fullName: 'Maria Alvarez',
  phone: '+1 555 0101',
  status: 'active' as const,
  enrolledAt: new Date('2026-09-29T09:12:00Z'),
  monitoringDays: 30,
  monitoringEndsAt: new Date('2026-10-29T09:12:00Z'),
  affectedSide: 'right' as const,
  dbs: null,
};
const draft = {
  fullName: 'Maria Alvarez',
  phone: '+1 555 0101',
  monitoringDays: '30',
  affectedSide: 'right' as const,
  dbs: 'unknown' as const,
};

describe('checkDetails', () => {
  it('sends only what changed', () => {
    expect(checkDetails({ ...draft, phone: ' +1 555 0111 ' }, maria, now)).toEqual({
      ok: true,
      update: { phone: '+1 555 0111' },
    });
    expect(checkDetails(draft, maria, now)).toEqual({ ok: true, update: {} });
  });

  it('starts from what the patient has, with not known for a missing side or DBS', () => {
    expect(detailsDraft(maria)).toEqual(draft);
  });

  it('sends a side or DBS once chosen, and null when set back to not known', () => {
    expect(checkDetails({ ...draft, dbs: 'yes' }, maria, now)).toEqual({
      ok: true,
      update: { dbs: true },
    });
    expect(checkDetails({ ...draft, affectedSide: 'unknown' }, maria, now)).toEqual({
      ok: true,
      update: { affectedSide: null },
    });
  });

  it("won't shorten monitoring to before today", () => {
    expect(minimumMonitoringDays(maria, now)).toBe(23);
    expect(checkDetails({ ...draft, monitoringDays: '20' }, maria, now)).toEqual({
      ok: false,
      errors: { monitoringDays: "Enter 23 to 90 days: they're on day 23 already." },
    });
    expect(checkDetails({ ...draft, monitoringDays: '45' }, maria, now)).toEqual({
      ok: true,
      update: { monitoringDays: 45 },
    });
  });

  it('lets any length be set before enrollment, and none after monitoring ends', () => {
    const pending = {
      ...maria,
      status: 'pending' as const,
      enrolledAt: null,
      monitoringEndsAt: null,
    };
    expect(minimumMonitoringDays(pending, now)).toBe(1);
    const ended = { ...maria, status: 'ended' as const };
    expect(minimumMonitoringDays(ended, now)).toBeNull();
    expect(checkDetails({ ...draft, monitoringDays: 'anything' }, ended, now)).toEqual({
      ok: true,
      update: {},
    });
  });

  it('uses the same name and phone rules as registering', () => {
    expect(checkDetails({ ...draft, fullName: ' ', phone: 'x' }, maria, now)).toMatchObject({
      ok: false,
      errors: {
        fullName: "Enter the patient's full name.",
        phone: 'Use only digits, spaces, +, - and brackets.',
      },
    });
  });
});

describe('care plan form', () => {
  const plan: CarePlan = {
    watchWrist: 'right',
    alertThresholds: {
      offHoursIncrease: 1,
      dyskinesiaHours: 2,
      missedDoseShare: 0.2,
      lowWearShare: 0.6,
    },
    usesClinicDefaults: true,
    updatedAt: null,
    updatedBy: null,
  };

  it('shows shares as percent, and turns them back into fractions', () => {
    const typed = carePlanDraft(plan);
    expect(typed.thresholds).toEqual({
      offHoursIncrease: '1',
      dyskinesiaHours: '2',
      missedDoseShare: '20',
      lowWearShare: '60',
    });
    expect(
      checkCarePlan({ ...typed, thresholds: { ...typed.thresholds, lowWearShare: '55' } }),
    ).toEqual({
      ok: true,
      update: {
        watchWrist: 'right',
        alertThresholds: { ...plan.alertThresholds, lowWearShare: 0.55 },
      },
    });
  });

  it("keeps each threshold in the Backend's range, and needs a wrist", () => {
    const typed = carePlanDraft({ ...plan, watchWrist: null });
    expect(
      checkCarePlan({
        ...typed,
        thresholds: { ...typed.thresholds, offHoursIncrease: '0.1', missedDoseShare: '2' },
      }),
    ).toEqual({
      ok: false,
      errors: {
        watchWrist: 'Choose the wrist the watch is worn on.',
        offHoursIncrease: 'Enter 0.25 to 6 hours.',
        missedDoseShare: 'Enter 5 to 100 percent.',
      },
    });
  });
});
