import { describe, expect, it } from 'vitest';
import { describeCondition, describeConditions } from './conditions';
import { monitoringProgress } from './monitoringPeriod';

const enrolledAt = new Date('2026-09-29T09:12:00Z');
const endsAt = new Date('2026-10-29T09:12:00Z');
const active = {
  status: 'active' as const,
  enrolledAt,
  monitoringDays: 30,
  monitoringEndsAt: endsAt,
};

describe('monitoringProgress', () => {
  it('counts the day of monitoring from 1', () => {
    expect(monitoringProgress(active, new Date('2026-09-29T10:00:00Z'))).toMatchObject({
      day: 1,
      over: false,
    });
    expect(monitoringProgress(active, new Date('2026-10-21T15:00:00Z'))).toMatchObject({
      day: 23,
      totalDays: 30,
      endsAt,
      over: false,
    });
  });

  it('is over once the time runs out, even before the Backend marks it ended', () => {
    expect(monitoringProgress(active, new Date('2026-10-29T09:12:00Z'))).toMatchObject({
      day: 30,
      over: true,
    });
  });

  it('is over when staff end it early', () => {
    expect(
      monitoringProgress({ ...active, status: 'ended' }, new Date('2026-10-05T00:00:00Z')),
    ).toMatchObject({ over: true });
  });

  it('works out the end when the Backend does not send it', () => {
    expect(
      monitoringProgress({ ...active, monitoringEndsAt: null }, new Date('2026-10-01T00:00:00Z'))
        ?.endsAt,
    ).toEqual(endsAt);
  });

  it('has nothing to show before the patient enrolls', () => {
    expect(
      monitoringProgress(
        { ...active, status: 'pending', enrolledAt: null, monitoringEndsAt: null },
        new Date(),
      ),
    ).toBeNull();
  });
});

describe('describeCondition', () => {
  it('names known conditions', () => {
    expect(describeCondition('parkinsons')).toBe("Parkinson's disease");
  });

  it('still shows a condition the portal does not know yet', () => {
    expect(describeConditions(['parkinsons', 'essential_tremor'])).toBe(
      "Parkinson's disease, Essential tremor",
    );
  });
});

describe('monitoring stopped early', () => {
  it('ends when it was stopped, on the day it was stopped', () => {
    const enrolled = new Date('2026-11-06T09:00:00Z');
    const stopped = new Date('2026-12-02T15:00:00Z');
    const progress = monitoringProgress(
      { status: 'ended', enrolledAt: enrolled, monitoringDays: 30, monitoringEndsAt: stopped },
      new Date('2026-12-03T10:00:00Z'),
    );
    expect(progress).toMatchObject({ over: true, stoppedEarly: true, day: 27, endsAt: stopped });
  });
});
