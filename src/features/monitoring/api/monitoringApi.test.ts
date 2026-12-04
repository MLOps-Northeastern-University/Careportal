import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { addDays } from '../model/days';
import type { MonitoringDay } from '../model/monitoring';
import {
  getDoseResponse,
  getMonitoringDay,
  getMonitoringSummary,
  getMonitoringTrend,
  getRawMovement,
} from './monitoringApi';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
const THOMAS = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const TODAY = '2026-10-21';
const YESTERDAY = '2026-10-20';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T15:00:00Z`));
  fakePatientsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

/** The tremor estimate at a time of day (UTC in tests), from the interval that covers it. */
function offAt(day: MonitoringDay, time: string) {
  const at = new Date(`${day.day}T${time}:00Z`).getTime();
  return day.symptoms.find(
    (s) => s.start.getTime() <= at && at < s.start.getTime() + day.intervalMinutes * 60_000,
  )?.off;
}

describe('getMonitoringSummary', () => {
  it("returns the numbers behind the patient's flag in the list", async () => {
    const summary = await getMonitoringSummary(MARIA);

    expect(summary).toMatchObject({
      periodDays: 14,
      offHoursPerDay: 3.5,
      offHoursBaseline: 2.2,
      doseAdherence: 1,
      watchWrist: 'right',
      timezone: 'UTC',
      firstDay: '2026-09-29',
      lastDay: TODAY,
    });
    expect(summary.lastSyncedAt).toEqual(new Date(`${TODAY}T14:54:00Z`));
  });

  it('stops at the last day of monitoring once it has ended', async () => {
    const summary = await getMonitoringSummary(WALTER);
    expect(summary).toMatchObject({ firstDay: '2026-08-02', lastDay: '2026-09-01' });
    expect(summary.lastSyncedAt).toEqual(new Date('2026-09-01T10:00:00Z'));
  });

  it('has nothing for a patient who has not enrolled', async () => {
    await expect(getMonitoringSummary(GEORGE)).rejects.toMatchObject({
      status: 404,
      message: "This patient hasn't started monitoring yet.",
    });
  });

  it('refuses an unknown patient and an id that is not a UUID', async () => {
    await expect(getMonitoringSummary(UNKNOWN)).rejects.toMatchObject({ status: 404 });
    await expect(getMonitoringSummary('nope')).rejects.toMatchObject({ status: 422 });
  });
});

describe('getMonitoringDay', () => {
  it('shows a patient OFF before the first dose and ON after it', async () => {
    const day = await getMonitoringDay(MARIA, YESTERDAY);

    expect(offAt(day, '06:30')).toBeGreaterThan(day.offCutoff);
    expect(offAt(day, '08:30')).toBeLessThan(day.offCutoff);
    expect(day.complete).toBe(true);
  });

  it("logs every scheduled dose, by the medicine's name", async () => {
    const day = await getMonitoringDay(MARIA, YESTERDAY);

    expect(day.doses.map((d) => d.scheduledFor)).toEqual(['07:00', '11:00', '15:00', '19:00']);
    expect(day.doses.every((d) => d.medicineName === 'Levodopa/Carbidopa')).toBe(true);
    expect(day.doses.every((d) => d.takenAt !== null)).toBe(true);
  });

  it('covers today only up to now, with later doses not yet taken', async () => {
    const day = await getMonitoringDay(MARIA, TODAY);

    const lastEnd = Math.max(...day.symptoms.map((s) => s.start.getTime() + 10 * 60_000));
    expect(lastEnd).toBeLessThanOrEqual(Date.now());
    expect(day.doses.find((d) => d.scheduledFor === '19:00')?.takenAt).toBeNull();
    expect(day.complete).toBe(false);
  });

  it('keeps each output on its own scale, the OFF likelihood inside its band', async () => {
    const day = await getMonitoringDay(DANIEL, YESTERDAY);

    for (const s of day.symptoms) {
      expect(s.offLow).toBeLessThanOrEqual(s.off);
      expect(s.off).toBeLessThanOrEqual(s.offHigh);
      expect(s.offLow).toBeGreaterThanOrEqual(0);
      expect(s.offHigh).toBeLessThanOrEqual(1);
      expect(s.dyskinesia ?? 0).toBeGreaterThanOrEqual(0);
      expect(s.dyskinesia ?? 0).toBeLessThanOrEqual(1);
      expect(s.tremor ?? 0).toBeLessThanOrEqual(2);
    }
    expect(Math.max(...day.symptoms.map((s) => s.dyskinesia ?? 0))).toBeGreaterThan(0.5);
  });

  it("carries each answered check-in's answers", async () => {
    const day = await getMonitoringDay(MARIA, YESTERDAY);
    const answered = day.checkIns.filter((c) => c.answeredAt !== null);
    expect(answered.length).toBeGreaterThan(0);
    for (const c of answered) {
      expect(c.kinesia).not.toBeNull();
      expect([0, 1, 2]).toContain(c.tremor);
    }
  });

  it('leaves gaps while the watch is off', async () => {
    const worn = (await getMonitoringDay(THOMAS, YESTERDAY)).symptoms.length;
    const allDay = (23 - 6) * 6;
    expect(worn).toBeLessThan(allDay * 0.8);
  });

  it('is the same every time it is asked for', async () => {
    const first = await getMonitoringDay(MARIA, YESTERDAY);
    const second = await getMonitoringDay(MARIA, YESTERDAY);
    expect(second).toEqual(first);
  });

  it('has no data before enrollment or after today', async () => {
    await expect(getMonitoringDay(MARIA, '2026-09-28')).rejects.toMatchObject({ status: 404 });
    await expect(getMonitoringDay(MARIA, addDays(TODAY, 1))).rejects.toMatchObject({
      status: 404,
      message: 'No monitoring data for this day.',
    });
    await expect(getMonitoringDay(MARIA, 'yesterday')).rejects.toMatchObject({ status: 422 });
  });
});

describe('getMonitoringTrend', () => {
  it('has one entry a day, oldest first, agreeing with the summary', async () => {
    const trend = await getMonitoringTrend(MARIA);

    expect(trend.days).toHaveLength(23);
    expect(trend.days[0]?.day).toBe('2026-09-29');
    expect(trend.days.at(-1)?.day).toBe(TODAY);
    const mean = (values: (number | null)[]) =>
      values.reduce<number>((sum, v) => sum + (v ?? 0), 0) / values.length;
    expect(mean(trend.days.slice(0, 7).map((d) => d.offHours))).toBeCloseTo(2.2, 1);
    expect(mean(trend.days.slice(-14).map((d) => d.offHours))).toBeCloseTo(3.5, 1);
  });

  it('covers only the most recent days asked for', async () => {
    const trend = await getMonitoringTrend(MARIA, 7);
    expect(trend.days.map((d) => d.day)).toEqual(
      Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6)),
    );
  });

  it("can't tell OFF time on days the watch was hardly worn", async () => {
    const trend = await getMonitoringTrend(THOMAS);
    const unknown = trend.days.filter((d) => d.offHours === null);
    expect(unknown.length).toBeGreaterThan(0);
    expect(unknown.every((d) => d.wearTime < 0.5)).toBe(true);
  });

  it('refuses a range the Backend would refuse', async () => {
    await expect(getMonitoringTrend(MARIA, 0)).rejects.toMatchObject({ status: 422 });
  });
});

describe('getDoseResponse', () => {
  it('shows doses wearing off sooner than in the first week', async () => {
    const response = await getDoseResponse(MARIA);

    expect(response).toMatchObject({ medicineName: 'Levodopa/Carbidopa', periodDays: 14 });
    const at = (points: typeof response.points, minutes: number) =>
      points.find((p) => p.minutes === minutes)?.tremor ?? Number.NaN;
    expect(at(response.points, 60)).toBeLessThan(response.offThreshold);
    expect(at(response.points, 210)).toBeGreaterThan(at(response.baselinePoints ?? [], 210));
  });
});

describe('getRawMovement', () => {
  it('returns the newest finished chunks, joined, in g', async () => {
    const raw = await getRawMovement(MARIA, 30);

    expect(raw.rateHz).toBe(25);
    expect(raw.chunks.length).toBeGreaterThanOrEqual(2);
    expect(raw.x).toHaveLength(raw.y.length);
    expect(raw.x).toHaveLength(raw.z.length);
    // 25 samples a second for every minute the chunks cover.
    const covered = raw.chunks.reduce((sum, c) => sum + (c.end.getTime() - c.start.getTime()), 0);
    expect(raw.x).toHaveLength((covered / 1000) * 25);
    expect(raw.chunks.at(-1)!.receivedAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('covers a week in averaged points, no more than an hour holds', async () => {
    const raw = await getRawMovement(MARIA, 7 * 24 * 60);

    expect(raw.intervalMs).toBe(6720);
    expect(raw.x.length).toBeLessThanOrEqual(90_000);
    expect(raw.chunks.length).toBeGreaterThan(100);
  });

  it('asks for the minutes it wants and refuses nonsense', async () => {
    await expect(getRawMovement(MARIA, 0)).rejects.toMatchObject({ status: 422 });
    await expect(getRawMovement(MARIA, 10081)).rejects.toMatchObject({ status: 422 });
    await expect(getRawMovement(UNKNOWN, 10)).rejects.toMatchObject({ status: 404 });
  });
});
