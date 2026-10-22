import { describe, expect, it } from 'vitest';
import { describeDoseTimes, formatDoseTime, parseDoseTime, parseDoseTimes } from './doseTimes';

describe('formatDoseTime', () => {
  it.each([
    ['07:00', '7 am'],
    ['15:30', '3:30 pm'],
    ['12:00', '12 pm'],
    ['00:00', '12 am'],
    ['23:59', '11:59 pm'],
  ])('shows %s as %s', (stored, shown) => {
    expect(formatDoseTime(stored)).toBe(shown);
  });

  it('shows anything unexpected as it is, rather than hiding it', () => {
    expect(formatDoseTime('noon')).toBe('noon');
  });
});

describe('describeDoseTimes', () => {
  it('lists the times in words', () => {
    expect(describeDoseTimes(['07:00', '11:00', '15:00', '19:00'])).toBe('7 am, 11 am, 3 pm, 7 pm');
  });
});

describe('parseDoseTime', () => {
  it.each([
    ['7:00', '07:00'],
    ['07:00', '07:00'],
    ['7 am', '07:00'],
    ['7am', '07:00'],
    ['3:30 PM', '15:30'],
    ['12 am', '00:00'],
    ['12 pm', '12:00'],
    ['19.00', '19:00'],
  ])('reads %s as %s', (typed, stored) => {
    expect(parseDoseTime(typed)).toBe(stored);
  });

  it.each(['7', '24:00', '7:60', '13 pm', '0 am', 'noon', ''])('refuses %j', (typed) => {
    expect(parseDoseTime(typed)).toBeNull();
  });
});

describe('parseDoseTimes', () => {
  it('returns the times in order, each once', () => {
    expect(parseDoseTimes('3 pm, 7 am, 15:00,, ')).toEqual({ ok: true, times: ['07:00', '15:00'] });
  });

  it('names the first part that is not a time', () => {
    expect(parseDoseTimes('7 am, lunch, 3 pm')).toEqual({ ok: false, invalid: 'lunch' });
  });
});
