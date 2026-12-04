import type { PatientDetail } from './patient';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface MonitoringProgress {
  /** Today's day of monitoring, from 1. Equals totalDays once monitoring is over. */
  day: number;
  totalDays: number;
  startedAt: Date;
  endsAt: Date;
  over: boolean;
  /** Ended before its planned last day (by staff, or by the patient in the app). */
  stoppedEarly: boolean;
}

/**
 * Where a patient is in their monitoring period. Null until they enroll.
 * Monitoring is over when its time runs out, or when staff end it early.
 */
export function monitoringProgress(
  patient: Pick<PatientDetail, 'status' | 'enrolledAt' | 'monitoringDays' | 'monitoringEndsAt'>,
  now: Date,
): MonitoringProgress | null {
  const { enrolledAt, monitoringDays } = patient;
  if (!enrolledAt) return null;

  const plannedEnd = new Date(enrolledAt.getTime() + monitoringDays * DAY_MS);
  const endsAt = patient.monitoringEndsAt ?? plannedEnd;
  const over = patient.status === 'ended' || now >= endsAt;
  // The Backend sends when it really ended, which is before the planned end if it was stopped.
  const stoppedEarly =
    patient.status === 'ended' && endsAt.getTime() < plannedEnd.getTime() - 60_000;
  const until = stoppedEarly ? endsAt : now;
  const daysIn = Math.floor((until.getTime() - enrolledAt.getTime()) / DAY_MS) + 1;
  const day =
    over && !stoppedEarly ? monitoringDays : Math.min(Math.max(daysIn, 1), monitoringDays);

  return { day, totalDays: monitoringDays, startedAt: enrolledAt, endsAt, over, stoppedEarly };
}
