import { describe, expect, it } from 'vitest';
import { groupByDay, isBookable, isUpcoming, type Appointment } from './appointments';

const NOW = new Date(2026, 9, 21, 11, 0);

const appointment = (start: Date, change: Partial<Appointment> = {}): Appointment => ({
  id: 'apt_1',
  patientId: 'p',
  patientName: 'Maria Alvarez',
  start,
  end: new Date(start.getTime() + 45 * 60_000),
  kind: 'in_person',
  withWhom: null,
  location: 'Room 4',
  videoUrl: null,
  status: 'confirmed',
  requestId: null,
  ...change,
});

describe('the schedule', () => {
  it('groups appointments by day, soonest first', () => {
    const late = appointment(new Date(2026, 9, 22, 15, 0), { id: 'b' });
    const early = appointment(new Date(2026, 9, 22, 9, 0), { id: 'a' });
    const next = appointment(new Date(2026, 9, 23, 9, 0), { id: 'c' });
    const days = groupByDay([next, late, early]);
    expect(days.map((d) => d.day)).toEqual([new Date(2026, 9, 22), new Date(2026, 9, 23)]);
    expect(days[0]?.appointments.map((a) => a.id)).toEqual(['a', 'b']);
  });

  it('counts what’s confirmed and not over as still to come, and books appointment requests only', () => {
    expect(isUpcoming(appointment(new Date(2026, 9, 21, 10, 30)), NOW)).toBe(true);
    expect(isUpcoming(appointment(new Date(2026, 9, 21, 9, 0)), NOW)).toBe(false);
    expect(isUpcoming(appointment(new Date(2026, 9, 22), { status: 'cancelled' }), NOW)).toBe(
      false,
    );
    expect(isBookable({ type: 'urgent_appointment' })).toBe(true);
    expect(isBookable({ type: 'call_back' })).toBe(false);
  });
});
