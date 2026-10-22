import { describe, expect, it } from 'vitest';
import type { MonitoringSummary } from './monitoring';
import { formatSignedHours, summaryTiles } from './summaryTiles';

const summary: MonitoringSummary = {
  periodDays: 14,
  offHoursPerDay: 3.5,
  offHoursBaseline: 2.2,
  dyskinesiaHoursPerDay: 0.7,
  doseAdherence: 1,
  wearTime: 0.92,
  watchWrist: 'right',
  lastSyncedAt: null,
  timezone: 'UTC',
  firstDay: '2026-09-29',
  lastDay: '2026-10-21',
};

const tile = (s: MonitoringSummary, id: string) => summaryTiles(s).find((t) => t.id === id);

describe('summaryTiles', () => {
  it('shows the four numbers, in order', () => {
    expect(summaryTiles(summary).map((t) => [t.label, t.value])).toEqual([
      ['Daily OFF time', '3.5 h'],
      ['Daily dyskinesia', '0.7 h'],
      ['Dose adherence', '100%'],
      ['Wear time', '92%'],
    ]);
  });

  it('compares OFF time with the first week, and marks a rise as worse', () => {
    expect(tile(summary, 'off_time')).toMatchObject({
      detail: '+1.3 h vs first week',
      tone: 'worse',
    });
  });

  it('marks a clear fall in OFF time as better, and a small change as neither', () => {
    expect(tile({ ...summary, offHoursPerDay: 1.5 }, 'off_time')?.tone).toBe('better');
    expect(tile({ ...summary, offHoursPerDay: 2.4 }, 'off_time')).toMatchObject({
      detail: '+0.2 h vs first week',
      tone: 'neutral',
    });
  });

  it('flags low adherence as worse and low wear time as a data issue', () => {
    expect(tile({ ...summary, doseAdherence: 0.71 }, 'dose_adherence')?.tone).toBe('worse');
    expect(tile({ ...summary, wearTime: 0.54 }, 'wear_time')?.tone).toBe('data_issue');
  });

  it('says when there is not enough data yet', () => {
    const early = { ...summary, offHoursPerDay: null, offHoursBaseline: null, wearTime: null };
    expect(tile(early, 'off_time')).toMatchObject({ value: null, detail: 'Not enough data yet' });
    expect(tile({ ...summary, offHoursBaseline: null }, 'off_time')?.detail).toBe(
      'No first-week baseline yet',
    );
    expect(tile(early, 'wear_time')).toMatchObject({ value: null, tone: 'neutral' });
  });
});

describe('formatSignedHours', () => {
  it('signs changes with a real minus sign', () => {
    expect(formatSignedHours(1.25)).toBe('+1.3 h');
    expect(formatSignedHours(-0.4)).toBe('−0.4 h');
    expect(formatSignedHours(0.02)).toBe('0 h');
  });
});
