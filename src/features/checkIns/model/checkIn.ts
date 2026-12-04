import { createPreference } from '@/lib/preferences';

/**
 * A check-in a patient answered, as the portal shows it: in the notifications and on the
 * patient's page. The Backend's shape is absorbed in ../api/checkInsApi.ts.
 */
export interface AnsweredCheckIn {
  id: string;
  patientId: string;
  patientName: string;
  answeredAt: Date;
  /** The clock hour the answers describe; null for questions about the whole day. */
  periodStart: Date | null;
  /** The care team asked for it ('care_team_request'), the app did ('prompt'), or the patient chose to. */
  trigger: string | null;
  /** Kinesia -3 (severe akinesia) to 3 (severe dyskinesia); null when not answered or asleep. */
  kinesia: number | null;
  /** Tremor 0 (none) to 2 (severe). */
  tremor: number | null;
  asleep: boolean | null;
  /** Every question and the answer chosen, in the pack's words and order. */
  answers: { id: string; question: string; answer: string }[];
  /** The watch's estimate for the hour the answers describe; null when it wasn't scored. */
  model: { tremor: number | null; off: number | null; dyskinesia: number | null } | null;
}

const KINESIA_LEVELS = ['', 'Slight', 'Discomforting', 'Severe'];
const TREMOR_WORDS = ['No tremor', 'Slight tremor', 'Severe tremor'];

/** How they said they moved: "Slight akinesia (OFF)", "Moving well (ON)", "Asleep". */
export function movementAnswer(checkIn: AnsweredCheckIn): string | null {
  if (checkIn.asleep) return 'Asleep';
  const { kinesia } = checkIn;
  if (kinesia === null) return null;
  if (kinesia === 0) return 'Moving well (ON)';
  const level = KINESIA_LEVELS[Math.abs(kinesia)] ?? '';
  return kinesia < 0 ? `${level} akinesia (OFF)` : `${level} dyskinesia`;
}

/** Whether they said yes to a yes-or-no question (a fall, freezing). */
function saidYes(checkIn: AnsweredCheckIn, id: string): boolean {
  return checkIn.answers.some((a) => a.id === id && a.answer === 'Yes');
}

/** They reported a fall: the notifications mark it. */
export function reportedFall(checkIn: AnsweredCheckIn): boolean {
  return saidYes(checkIn, 'fall');
}

/** One line for the list: "Slight akinesia (OFF) · severe tremor · fell". */
export function describeCheckIn(checkIn: AnsweredCheckIn): string {
  const parts = [
    movementAnswer(checkIn),
    checkIn.tremor === null ? null : (TREMOR_WORDS[checkIn.tremor] ?? null),
    saidYes(checkIn, 'freezing') ? 'froze' : null,
    reportedFall(checkIn) ? 'fell' : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 0) return 'Answered a check-in';
  const [first = '', ...rest] = parts;
  return [first, ...rest.map((p) => p.charAt(0).toLowerCase() + p.slice(1))].join(' · ');
}

/** Who asked: "Asked by the care team", "Asked by the app", "Their own". */
export function describeTrigger(trigger: string | null): string {
  if (trigger === 'care_team_request') return 'Asked by the care team';
  if (trigger === 'patient') return 'They chose to';
  return 'Asked by the app';
}

/** The moment on the timeline the answers are about: the middle of their hour, or when answered. */
export function checkInMoment(checkIn: AnsweredCheckIn): Date {
  return checkIn.periodStart
    ? new Date(checkIn.periodStart.getTime() + 30 * 60_000)
    : checkIn.answeredAt;
}

/** The search parameter that opens a check-in on the patient's page. */
export const CHECK_IN_PARAM = 'checkIn';

/** The patient's page, at this check-in. */
export function checkInHref(checkIn: Pick<AnsweredCheckIn, 'id' | 'patientId'>): string {
  return `/patients/${checkIn.patientId}?${CHECK_IN_PARAM}=${encodeURIComponent(checkIn.id)}#check-ins`;
}

type PanelState = 'open' | 'closed';

/** Whether the notifications pane is open. Remembered in this browser. */
export const notificationsPanel = createPreference<PanelState>(
  'mednova.notifications',
  'closed',
  (value): value is PanelState => value === 'open' || value === 'closed',
);

/** When the newest check-in seen in the notifications was answered (ISO), or '' before any. */
export const checkInsSeen = createPreference<string>(
  'mednova.checkInsSeen',
  '',
  (value): value is string => value === '' || !Number.isNaN(Date.parse(value)),
);

/** The check-ins answered after the newest one seen. */
export function unseen(checkIns: readonly AnsweredCheckIn[], seen: string): AnsweredCheckIn[] {
  const after = seen ? Date.parse(seen) : Number.NEGATIVE_INFINITY;
  return checkIns.filter((c) => c.answeredAt.getTime() > after);
}
