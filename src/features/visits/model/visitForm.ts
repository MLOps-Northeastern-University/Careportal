import {
  SCREENING_TOPICS,
  type BloodPressure,
  type Concern,
  type DyskinesiaDuringExam,
  type MedicationState,
  type Referral,
  type ScreeningTopic,
  type VisitInput,
  type VisitSetting,
} from './visit';

/** The record-visit form as typed. Empty strings are "not recorded". */
export interface VisitDraft {
  date: string;
  time: string;
  setting: VisitSetting;
  medicationState: MedicationState | '';
  lastDoseTime: string;
  updrsPart3Total: string;
  restTremorScore: string;
  dyskinesiaDuringExam: DyskinesiaDuringExam | '';
  offHoursPerDay: string;
  dyskinesiaHoursPerDay: string;
  hoehnYahr: string;
  fallsSinceLastVisit: string;
  freezingOfGait: 'yes' | 'no' | '';
  lyingSystolic: string;
  lyingDiastolic: string;
  standingSystolic: string;
  standingDiastolic: string;
  screening: Record<ScreeningTopic, Concern>;
  mocaScore: string;
  exerciseAdvised: boolean;
  referrals: Referral[];
  plan: string;
  nextVisitOn: string;
}

export type VisitDraftField = Exclude<
  keyof VisitDraft,
  'screening' | 'referrals' | 'exerciseAdvised'
>;
export type VisitErrors = Partial<Record<VisitDraftField | 'bpLying' | 'bpStanding', string>>;

export const PLAN_MAX_LENGTH = 2000;

const pad = (n: number) => String(n).padStart(2, '0');

/** A blank form for now: today's date and time, in the clinician's own clock. */
export function emptyVisit(now: Date): VisitDraft {
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    setting: 'clinic',
    medicationState: '',
    lastDoseTime: '',
    updrsPart3Total: '',
    restTremorScore: '',
    dyskinesiaDuringExam: '',
    offHoursPerDay: '',
    dyskinesiaHoursPerDay: '',
    hoehnYahr: '',
    fallsSinceLastVisit: '',
    freezingOfGait: '',
    lyingSystolic: '',
    lyingDiastolic: '',
    standingSystolic: '',
    standingDiastolic: '',
    screening: Object.fromEntries(SCREENING_TOPICS.map((t) => [t.key, 'not_asked'])) as Record<
      ScreeningTopic,
      Concern
    >,
    mocaScore: '',
    exerciseAdvised: false,
    referrals: [],
    plan: '',
    nextVisitOn: '',
  };
}

const WHOLE = /^\d+$/;
const DECIMAL = /^\d+(\.\d+)?$/;

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** An optional whole number in a range: empty is null. */
function wholeOrNull(text: string, min: number, max: number, error: string): Parsed<number | null> {
  const t = text.trim();
  if (!t) return { ok: true, value: null };
  const n = Number(t);
  return WHOLE.test(t) && n >= min && n <= max ? { ok: true, value: n } : { ok: false, error };
}

function decimalOrNull(
  text: string,
  min: number,
  max: number,
  error: string,
): Parsed<number | null> {
  const t = text.trim();
  if (!t) return { ok: true, value: null };
  const n = Number(t);
  return DECIMAL.test(t) && n >= min && n <= max ? { ok: true, value: n } : { ok: false, error };
}

/** Both numbers of a reading, or neither. */
function bloodPressure(sys: string, dia: string): Parsed<BloodPressure | null> {
  if (!sys.trim() && !dia.trim()) return { ok: true, value: null };
  const s = wholeOrNull(sys, 50, 260, '');
  const d = wholeOrNull(dia, 30, 160, '');
  if (!s.ok || !d.ok || s.value === null || d.value === null) {
    return { ok: false, error: 'Enter both numbers: systolic 50 to 260, diastolic 30 to 160.' };
  }
  if (d.value >= s.value) return { ok: false, error: 'Diastolic should be lower than systolic.' };
  return { ok: true, value: { systolic: s.value, diastolic: d.value } };
}

/** A local date and time ("2026-10-21", "10:40") as a moment, or null if either is invalid. */
function localMoment(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const moment = new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  return Number.isNaN(moment.getTime()) ? null : moment;
}

/**
 * Check the form the way the Backend will. Most ratings are optional: a video
 * visit can't take blood pressure or a full motor exam. The time, the setting and
 * the medication state are needed, because no score means anything without them.
 */
export function checkVisit(
  draft: VisitDraft,
  now: Date,
): { ok: true; visit: VisitInput } | { ok: false; errors: VisitErrors } {
  const errors: VisitErrors = {};
  const take = <T>(field: keyof VisitErrors, parsed: Parsed<T>): T | null => {
    if (parsed.ok) return parsed.value;
    errors[field] = parsed.error;
    return null;
  };

  const visitedAt = localMoment(draft.date, draft.time);
  if (!visitedAt) errors.date = 'Enter the date and time of the visit.';
  else if (visitedAt.getTime() > now.getTime() + 5 * 60_000)
    errors.date = "A visit can't be in the future.";

  if (draft.medicationState === '')
    errors.medicationState = 'Say whether they were ON or OFF during the exam.';

  let lastDoseAt: Date | null = null;
  if (draft.lastDoseTime.trim()) {
    lastDoseAt = localMoment(draft.date, draft.lastDoseTime);
    if (!lastDoseAt) errors.lastDoseTime = 'Enter a time like 07:00.';
    else if (visitedAt && lastDoseAt > visitedAt)
      errors.lastDoseTime = 'The last dose should be before the exam.';
  }

  const updrsPart3Total = take(
    'updrsPart3Total',
    wholeOrNull(draft.updrsPart3Total, 0, 132, 'Enter 0 to 132.'),
  );
  const restTremorScore = take(
    'restTremorScore',
    wholeOrNull(draft.restTremorScore, 0, 4, 'Choose 0 to 4.'),
  );
  const offHoursPerDay = take(
    'offHoursPerDay',
    decimalOrNull(draft.offHoursPerDay, 0, 24, 'Enter 0 to 24 hours.'),
  );
  const dyskinesiaHoursPerDay = take(
    'dyskinesiaHoursPerDay',
    decimalOrNull(draft.dyskinesiaHoursPerDay, 0, 24, 'Enter 0 to 24 hours.'),
  );
  if (
    offHoursPerDay !== null &&
    dyskinesiaHoursPerDay !== null &&
    offHoursPerDay + dyskinesiaHoursPerDay > 24
  ) {
    errors.dyskinesiaHoursPerDay = 'OFF and dyskinesia time add up to more than a day.';
  }
  const fallsSinceLastVisit = take(
    'fallsSinceLastVisit',
    wholeOrNull(draft.fallsSinceLastVisit, 0, 99, 'Enter 0 to 99.'),
  );
  const mocaScore = take('mocaScore', wholeOrNull(draft.mocaScore, 0, 30, 'Enter 0 to 30.'));
  const bpLying = take('bpLying', bloodPressure(draft.lyingSystolic, draft.lyingDiastolic));
  const bpStanding = take(
    'bpStanding',
    bloodPressure(draft.standingSystolic, draft.standingDiastolic),
  );

  if (draft.plan.length > PLAN_MAX_LENGTH)
    errors.plan = `Use at most ${PLAN_MAX_LENGTH} characters.`;
  if (draft.nextVisitOn && visitedAt && draft.nextVisitOn < draft.date) {
    errors.nextVisitOn = 'The next visit should be after this one.';
  }

  if (Object.keys(errors).length > 0 || !visitedAt || draft.medicationState === '') {
    return { ok: false, errors };
  }

  return {
    ok: true,
    visit: {
      visitedAt,
      setting: draft.setting,
      medicationState: draft.medicationState,
      lastDoseAt,
      updrsPart3Total,
      restTremorScore,
      dyskinesiaDuringExam: draft.dyskinesiaDuringExam || null,
      offHoursPerDay,
      dyskinesiaHoursPerDay,
      hoehnYahr: draft.hoehnYahr ? Number(draft.hoehnYahr) : null,
      fallsSinceLastVisit,
      freezingOfGait: draft.freezingOfGait === '' ? null : draft.freezingOfGait === 'yes',
      bpLying,
      bpStanding,
      screening: { ...draft.screening },
      mocaScore,
      exerciseAdvised: draft.exerciseAdvised,
      referrals: [...draft.referrals],
      plan: draft.plan.trim(),
      nextVisitOn: draft.nextVisitOn || null,
    },
  };
}
