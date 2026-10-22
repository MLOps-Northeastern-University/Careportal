import {
  SCREENING_TOPICS,
  type BloodPressure,
  type Concern,
  type DyskinesiaDuringExam,
  type MedicationState,
  type Referral,
  type ScreeningTopic,
  type VisitChanges,
  type VisitInProgress,
  type VisitInput,
  type VisitSetting,
} from './visit';
import { NOTE_MAX_LENGTH } from './note';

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
  note: string;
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
    note: '',
  };
}

const asText = (n: number | null) => (n === null ? '' : String(n));

/** A visit in progress back in the form, to carry on with it. */
export function draftFromVisit(visit: VisitInProgress): VisitDraft {
  const at = visit.visitedAt;
  const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return {
    date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
    time: clock(at),
    setting: visit.setting,
    medicationState: visit.medicationState ?? '',
    lastDoseTime: visit.lastDoseAt ? clock(visit.lastDoseAt) : '',
    updrsPart3Total: asText(visit.updrsPart3Total),
    restTremorScore: asText(visit.restTremorScore),
    dyskinesiaDuringExam: visit.dyskinesiaDuringExam ?? '',
    offHoursPerDay: asText(visit.offHoursPerDay),
    dyskinesiaHoursPerDay: asText(visit.dyskinesiaHoursPerDay),
    hoehnYahr: asText(visit.hoehnYahr),
    fallsSinceLastVisit: asText(visit.fallsSinceLastVisit),
    freezingOfGait: visit.freezingOfGait === null ? '' : visit.freezingOfGait ? 'yes' : 'no',
    lyingSystolic: asText(visit.bpLying?.systolic ?? null),
    lyingDiastolic: asText(visit.bpLying?.diastolic ?? null),
    standingSystolic: asText(visit.bpStanding?.systolic ?? null),
    standingDiastolic: asText(visit.bpStanding?.diastolic ?? null),
    screening: { ...visit.screening },
    mocaScore: asText(visit.mocaScore),
    exerciseAdvised: visit.exerciseAdvised,
    referrals: [...visit.referrals],
    plan: visit.plan,
    nextVisitOn: visit.nextVisitOn ?? '',
    note: visit.note,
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
 * Read the form as far as it can be: every field that makes sense, as it would be
 * saved, and an error for each that doesn't. Saving a visit in progress sends the
 * values; fields with an error stay on screen until they're fixed.
 */
export function parseVisit(
  draft: VisitDraft,
  now: Date,
): { values: VisitChanges; errors: VisitErrors } {
  const errors: VisitErrors = {};
  const values: VisitChanges = {};
  const take = <K extends keyof VisitChanges>(
    key: K,
    field: keyof VisitErrors,
    parsed: Parsed<VisitChanges[K]>,
  ) => {
    if (parsed.ok) values[key] = parsed.value;
    else errors[field] = parsed.error;
  };

  const visitedAt = localMoment(draft.date, draft.time);
  if (!visitedAt) errors.date = 'Enter the date and time of the visit.';
  else if (visitedAt.getTime() > now.getTime() + 5 * 60_000)
    errors.date = "A visit can't be in the future.";
  else values.visitedAt = visitedAt;

  values.setting = draft.setting;
  values.medicationState = draft.medicationState || null;

  if (!draft.lastDoseTime.trim()) values.lastDoseAt = null;
  else {
    const lastDoseAt = localMoment(draft.date, draft.lastDoseTime);
    if (!lastDoseAt) errors.lastDoseTime = 'Enter a time like 07:00.';
    else if (visitedAt && lastDoseAt > visitedAt)
      errors.lastDoseTime = 'The last dose should be before the exam.';
    else values.lastDoseAt = lastDoseAt;
  }

  take(
    'updrsPart3Total',
    'updrsPart3Total',
    wholeOrNull(draft.updrsPart3Total, 0, 132, 'Enter 0 to 132.'),
  );
  take(
    'restTremorScore',
    'restTremorScore',
    wholeOrNull(draft.restTremorScore, 0, 4, 'Choose 0 to 4.'),
  );
  values.dyskinesiaDuringExam = draft.dyskinesiaDuringExam || null;
  take(
    'offHoursPerDay',
    'offHoursPerDay',
    decimalOrNull(draft.offHoursPerDay, 0, 24, 'Enter 0 to 24 hours.'),
  );
  take(
    'dyskinesiaHoursPerDay',
    'dyskinesiaHoursPerDay',
    decimalOrNull(draft.dyskinesiaHoursPerDay, 0, 24, 'Enter 0 to 24 hours.'),
  );
  const off = values.offHoursPerDay;
  const dyskinesia = values.dyskinesiaHoursPerDay;
  if (off != null && dyskinesia != null && off + dyskinesia > 24) {
    errors.dyskinesiaHoursPerDay = 'OFF and dyskinesia time add up to more than a day.';
    delete values.dyskinesiaHoursPerDay;
  }
  values.hoehnYahr = draft.hoehnYahr ? Number(draft.hoehnYahr) : null;
  take(
    'fallsSinceLastVisit',
    'fallsSinceLastVisit',
    wholeOrNull(draft.fallsSinceLastVisit, 0, 99, 'Enter 0 to 99.'),
  );
  values.freezingOfGait = draft.freezingOfGait === '' ? null : draft.freezingOfGait === 'yes';
  take('bpLying', 'bpLying', bloodPressure(draft.lyingSystolic, draft.lyingDiastolic));
  take('bpStanding', 'bpStanding', bloodPressure(draft.standingSystolic, draft.standingDiastolic));
  values.screening = { ...draft.screening };
  take('mocaScore', 'mocaScore', wholeOrNull(draft.mocaScore, 0, 30, 'Enter 0 to 30.'));
  values.exerciseAdvised = draft.exerciseAdvised;
  values.referrals = [...draft.referrals];

  if (draft.plan.length > PLAN_MAX_LENGTH)
    errors.plan = `Use at most ${PLAN_MAX_LENGTH} characters.`;
  else values.plan = draft.plan.trim();
  if (draft.nextVisitOn && visitedAt && draft.nextVisitOn < draft.date) {
    errors.nextVisitOn = 'The next visit should be after this one.';
  } else values.nextVisitOn = draft.nextVisitOn || null;
  if (draft.note.length > NOTE_MAX_LENGTH)
    errors.note = `Use at most ${NOTE_MAX_LENGTH} characters.`;
  else values.note = draft.note.trim();

  return { values, errors };
}

/**
 * Check the form the way the Backend will before signing. Most ratings are
 * optional: a video visit can't take blood pressure or a full motor exam. The time,
 * the setting and the medication state are needed, because no score means anything
 * without them.
 */
export function checkVisit(
  draft: VisitDraft,
  now: Date,
): { ok: true; visit: VisitInput } | { ok: false; errors: VisitErrors } {
  const { values, errors } = parseVisit(draft, now);
  if (!values.medicationState)
    errors.medicationState = 'Say whether they were ON or OFF during the exam.';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  // With no errors, parseVisit has given every field a value.
  return { ok: true, visit: { ...values, medicationState: values.medicationState } as VisitInput };
}
