import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  browserIsElsewhere,
  clockIn,
  dayIn,
  firstOpenDay,
  formatClockIn,
  formatDay,
  formatDayLong,
  formatMonth,
  formatRange,
  isWeekend,
  monthOf,
  nextOpenDay,
  weekdayOf,
  zonedTime,
  zoneCity,
} from './clinicTime';

const NY = 'America/New_York';

describe('the clinic’s clock', () => {
  it('reads a moment as the clinic’s day and time, and back', () => {
    const late = new Date('2026-11-24T03:30:00Z');
    expect(dayIn(late, NY)).toBe('2026-11-23');
    expect(clockIn(late, NY)).toBe('22:30');
    expect(formatClockIn(late, NY)).toBe('10:30 pm');
    expect(formatClockIn(new Date('2026-11-23T05:05:00Z'), NY)).toBe('12:05 am');
    const nine = new Date('2026-11-23T14:00:00Z');
    expect(formatRange(nine, new Date('2026-11-23T14:30:00Z'), NY)).toBe('9:00–9:30 am');
    expect(
      formatRange(new Date('2026-11-23T16:30:00Z'), new Date('2026-11-23T17:00:00Z'), NY),
    ).toBe('11:30 am–12:00 pm');
    expect(zonedTime('2026-11-23', '10:00', NY)).toEqual(new Date('2026-11-23T15:00:00Z'));
    // Summer time: four hours behind
    expect(zonedTime('2026-07-01', '10:00', NY)).toEqual(new Date('2026-07-01T14:00:00Z'));
    // The night the clocks go back
    expect(zonedTime('2026-11-01', '09:00', NY)).toEqual(new Date('2026-11-01T14:00:00Z'));
  });

  it('counts days and months on the calendar', () => {
    expect(weekdayOf('2026-11-23')).toBe(1);
    expect(isWeekend('2026-11-22')).toBe(true);
    expect(isWeekend('2026-11-23')).toBe(false);
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(monthOf('2026-11-23')).toBe('2026-11-01');
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01');
    expect(addMonths('2026-01-01', -1)).toBe('2025-12-01');
    expect(firstOpenDay(new Date('2026-11-21T15:00:00Z'), NY)).toBe('2026-11-23');
    expect(nextOpenDay('2026-11-20')).toBe('2026-11-23');
    expect(nextOpenDay('2026-11-23')).toBe('2026-11-24');
  });

  it('names days, months and the zone', () => {
    expect(formatDay('2026-11-23')).toBe('Mon 23 Nov');
    expect(formatDayLong('2026-11-23')).toBe('Monday 23 November');
    expect(formatMonth('2026-11-01')).toBe('November 2026');
    expect(zoneCity(NY)).toBe('New York');
    expect(zoneCity('UTC')).toBe('UTC');
    expect(browserIsElsewhere(Intl.DateTimeFormat().resolvedOptions().timeZone)).toBe(false);
    expect(browserIsElsewhere('Pacific/Chatham')).toBe(true);
  });
});
