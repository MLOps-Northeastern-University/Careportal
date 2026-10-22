/**
 * Who is due to be seen on a day: each patient whose last signed visit booked the
 * next one for it. From the visits' own next-visit dates, so there are no times.
 */
export type DueStatus = 'not_started' | 'in_progress' | 'seen';

export interface DueVisit {
  patientId: string;
  fullName: string;
  /** The visit that booked this one, YYYY-MM-DD. */
  lastVisitOn: string;
  status: DueStatus;
}

export const DUE_STATUS_LABELS: Record<DueStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  seen: 'Seen',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Today on this computer's clock, as YYYY-MM-DD. */
export function localDay(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
