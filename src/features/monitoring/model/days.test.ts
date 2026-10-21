import { describe, expect, it } from 'vitest';
import { addDays, dayIn, describeDay, formatDay, minutesIntoDay, recentDays } from './days';

const NEW_YORK = 'America/New_York';

describe('dayIn and minutesIntoDay', () => {
  it("use the patient's time zone, not the clinician's", () => {
    const moment = new Date('2026-10-21T03:30:00Z');
    expect(dayIn(moment, 'UTC')).toBe('2026-10-21');
    expect(dayIn(moment, NEW_YORK)).toBe('2026-10-20');
    expect(minutesIntoDay(moment, 'UTC')).toBe(3 * 60 + 30);
    expect(minutesIntoDay(moment, NEW_YORK)).toBe(23 * 60 + 30);
  });

  it('count midnight as 0, not 24:00', () => {
    expect(minutesIntoDay(new Date('2026-10-21T00:05:00Z'), 'UTC')).toBe(5);
  });
});

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
  });

  it('is not thrown by clock changes', () => {
    // US clocks go back on 1 November 2026.
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
  });
});

describe('describeDay', () => {
  const now = new Date('2026-10-21T15:00:00Z');

  it('says today and yesterday, then the date', () => {
    expect(describeDay('2026-10-21', now, 'UTC')).toBe('Today');
    expect(describeDay('2026-10-20', now, 'UTC')).toBe('Yesterday');
    expect(describeDay('2026-10-19', now, 'UTC')).toBe('19 Oct');
    expect(formatDay('2026-09-01')).toBe('1 Sept');
  });

  it("goes by the patient's day: just after midnight UTC is still yesterday in New York", () => {
    const lateEvening = new Date('2026-10-21T02:00:00Z');
    expect(describeDay('2026-10-20', lateEvening, NEW_YORK)).toBe('Today');
  });
});

describe('recentDays', () => {
  const now = new Date('2026-10-21T15:00:00Z');

  it('offers the last three days with data, newest first', () => {
    expect(recentDays({ firstDay: '2026-09-29', lastDay: '2026-10-21' }, now, 'UTC')).toEqual([
      { day: '2026-10-21', label: 'Today' },
      { day: '2026-10-20', label: 'Yesterday' },
      { day: '2026-10-19', label: '19 Oct' },
    ]);
  });

  it('never goes before the first day', () => {
    expect(
      recentDays({ firstDay: '2026-10-20', lastDay: '2026-10-21' }, now, 'UTC').map((d) => d.day),
    ).toEqual(['2026-10-21', '2026-10-20']);
  });

  it('ends at the last day of a finished monitoring period', () => {
    expect(
      recentDays({ firstDay: '2026-08-02', lastDay: '2026-09-01' }, now, 'UTC').map((d) => d.label),
    ).toEqual(['1 Sept', '31 Aug', '30 Aug']);
  });
});
