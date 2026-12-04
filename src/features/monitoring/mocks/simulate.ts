import type { BackendSchemas } from '@/api/schemas';
import { fakeCarePlans } from '@/features/patients/mocks/fakeCarePlans';
import type { FakePatient } from '@/features/patients/mocks/fixtures';
import { addDays, browserTimeZone, dayIn } from '../model/days';
import type { MonitoringProfile } from './profiles';
import { seededRandom } from './random';

/*
 * A small, deterministic model of a Parkinson's patient on levodopa, so the fake
 * API returns believable monitoring data: OFF in the morning before the first
 * dose, ON about 40 minutes after each one, wearing off after a few hours,
 * dyskinesia at the peak, gaps when the watch is off. Synthetic, not clinical.
 *
 * The fake patient lives in the browser's time zone, so "today" in the portal is
 * today on the developer's clock. Tests run in UTC.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
export const INTERVAL_MINUTES = 10;
/** The model judges the watch in 10-second windows; each interval is the average of its own. */
const WINDOW_SECONDS = 10;
export const OFF_THRESHOLD = 2;
/** Waking hours, in minutes since midnight: 6 am to 11 pm. */
const WAKING_START = 6 * 60;
const WAKING_END = 23 * 60;
const BASELINE_DAYS = 7;
const SUMMARY_DAYS = 14;
const CHECK_IN_TIMES = [10 * 60, 14 * 60 + 30, 19 * 60];
/** Below this share of waking hours worn, a day's OFF time can't be told. */
const MIN_WEAR_FOR_TREND = 0.5;

export const fakeTimeZone = browserTimeZone;

const round2 = (value: number) => Math.round(value * 100) / 100;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function smoothstep(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** A moment on a day, in the browser's (and so the fake patient's) time zone. */
function at(day: string, minutes: number): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(year, month - 1, date, 0, minutes);
}

function minutesFromTime(time: string): number {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  return hours * 60 + minutes;
}

/** How near one dose is to its peak level in the blood, 0 to 1: highest about 75 minutes in. */
function dosePeak(minutes: number): number {
  return Math.exp(-(((minutes - 75) / 50) ** 2));
}

/** How much of one dose is working, 0 to 1, `minutes` after it was taken. */
export function doseEffect(minutes: number, onsetMinutes: number, effectHours: number): number {
  if (minutes < 0) return 0;
  const wearOffStart = effectHours * 60;
  return (
    smoothstep(0, onsetMinutes, minutes) *
    (1 - smoothstep(wearOffStart, wearOffStart + 50, minutes))
  );
}

export interface MonitoringRange {
  firstDay: string;
  lastDay: string;
  /** The last moment with data: now, or when monitoring ended. */
  until: Date;
  /** Days of monitoring so far, including today. */
  elapsedDays: number;
}

/** Which days have data. Null for a patient who hasn't enrolled. */
export function monitoringRange(patient: FakePatient, now: Date): MonitoringRange | null {
  if (patient.status === 'pending' || patient.enrolled_at === null) return null;
  const timeZone = fakeTimeZone();
  const enrolledAt = new Date(patient.enrolled_at);
  const endsAt = patient.ended_at
    ? new Date(patient.ended_at)
    : new Date(enrolledAt.getTime() + patient.monitoring_days * DAY_MS);
  const until = now < endsAt ? now : endsAt;
  const firstDay = dayIn(enrolledAt, timeZone);
  const lastDay = dayIn(until, timeZone);
  const elapsedDays =
    Math.round((at(lastDay, 0).getTime() - at(firstDay, 0).getTime()) / DAY_MS) + 1;
  return { firstDay, lastDay, until, elapsedDays };
}

/** Which day of monitoring `day` is, from 0. */
function dayIndex(range: MonitoringRange, day: string): number {
  return Math.round((at(day, 0).getTime() - at(range.firstDay, 0).getTime()) / DAY_MS);
}

/** How long doses worked on a day: as in the first week, moving to today's value. */
function effectHoursOn(profile: MonitoringProfile, range: MonitoringRange, day: string): number {
  const index = dayIndex(range, day);
  const progress = smoothstep(
    BASELINE_DAYS - 1,
    Math.max(BASELINE_DAYS, range.elapsedDays - 1),
    index,
  );
  return (
    profile.baselineEffectHours + (profile.effectHours - profile.baselineEffectHours) * progress
  );
}

function levodopaOf(patient: FakePatient) {
  return (
    patient.prescription.find((medicine) => /levodopa/i.test(medicine.name)) ??
    patient.prescription[0] ??
    null
  );
}

export function simulateSummary(
  patient: FakePatient,
  profile: MonitoringProfile,
  range: MonitoringRange,
  now: Date,
): BackendSchemas['MonitoringSummary'] {
  const { summary } = profile;
  const synced =
    patient.status === 'active'
      ? new Date(now.getTime() - profile.syncedMinutesAgo * MINUTE_MS)
      : range.until;
  return {
    period_days: SUMMARY_DAYS,
    off_hours_per_day: summary.offHours,
    off_hours_baseline: range.elapsedDays >= BASELINE_DAYS ? summary.offHoursBaseline : null,
    dyskinesia_hours_per_day: summary.dyskinesiaHours,
    dose_adherence: summary.doseAdherence,
    wear_time: summary.wearTime,
    watch_wrist: fakeCarePlans.get(patient.id).watch_wrist,
    last_synced_at: synced.toISOString(),
    timezone: fakeTimeZone(),
    first_day: range.firstDay,
    last_day: range.lastDay,
  };
}

export function simulateDay(
  patient: FakePatient,
  profile: MonitoringProfile,
  range: MonitoringRange,
  day: string,
): BackendSchemas['MonitoringDay'] {
  const random = seededRandom(`${patient.id}:${day}`);
  const until = range.until;
  const levodopa = levodopaOf(patient);
  const effectHours = effectHoursOn(profile, range, day);

  // Doses: each scheduled time, taken a little late or (sometimes) not at all.
  const doses: BackendSchemas['DoseEvent'][] = [];
  const levodopaTaken: number[] = [];
  for (const medicine of patient.prescription) {
    for (const time of medicine.times) {
      const scheduled = minutesFromTime(time);
      const missed = random.next() < profile.missedDoseShare;
      // Some of the doses not taken were skipped on purpose (the patient pressed Skip).
      const skipped = missed && random.next() < 0.4;
      // Mostly within half an hour; now and then much later.
      const late = random.next() < 0.12 ? 35 + random.next() * 50 : 0;
      const takenMinute = scheduled + Math.round(clamp(6 + random.normal() * 8, -10, 25) + late);
      const takenAt = at(day, takenMinute);
      const taken = !missed && takenAt <= until;
      doses.push({
        medicine_name: medicine.name,
        scheduled_for: time,
        taken_at: taken ? takenAt.toISOString() : null,
        skipped: skipped && at(day, scheduled) <= until,
      });
      if (taken && medicine === levodopa) levodopaTaken.push(takenMinute);
    }
  }
  doses.sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? ''));

  // The watch is on or off for whole hours at a time.
  const worn = new Map<number, boolean>();
  for (let hour = WAKING_START / 60; hour < WAKING_END / 60; hour++) {
    worn.set(hour, random.next() < profile.wearShare);
  }

  const symptoms: BackendSchemas['SymptomInterval'][] = [];
  const windowOffsets: number[] = [];
  const windowTremor: number[] = [];
  const windowOff: number[] = [];
  const windowDyskinesia: number[] = [];
  const windowAsleep: number[] = [];
  const windowTremorScore: number[] = [];
  // Each interval's OFF likelihood and tremor, for the check-ins' answers.
  const stateAt = new Map<number, { off: number; dyskinesia: number; tremor: number }>();
  let noise = 0;
  for (let minute = WAKING_START; minute < WAKING_END; minute += INTERVAL_MINUTES) {
    noise = 0.75 * noise + 0.25 * random.normal();
    const start = at(day, minute);
    if (start.getTime() + INTERVAL_MINUTES * MINUTE_MS > until.getTime()) break;
    if (!worn.get(Math.floor(minute / 60))) continue;

    const effect = Math.min(
      1,
      levodopaTaken.reduce(
        (sum, taken) => sum + doseEffect(minute - taken, profile.onsetMinutes, effectHours),
        0,
      ),
    );
    const tremor = clamp(
      profile.offTremor - (profile.offTremor - profile.onTremor) * effect + noise * 0.6,
      0,
      4,
    );
    // Least sure while switching between ON and OFF.
    const halfWidth = 0.2 + 0.3 * (1 - Math.abs(2 * effect - 1)) + 0.1 * random.next();
    // Peak-dose dyskinesia: strongest when a dose peaks, and only while it's working.
    const peak = Math.min(
      1,
      levodopaTaken.reduce((sum, taken) => sum + dosePeak(minute - taken), 0),
    );
    const dyskinesia = clamp(
      profile.peakDyskinesia * peak * smoothstep(0.5, 1, effect) + 0.04 * random.next(),
      0,
      1,
    );

    // The OFF likelihood follows the same wearing-off curve (the older 0–4 field is it times 4);
    // tremor, on the diary's 0–2, rises with it for a tremor-dominant patient.
    const off = clamp(tremor / 4, 0, 1);
    const tremorScore = clamp(off * 2 * profile.offTremor * 0.3 + 0.15 * random.normal(), 0, 2);
    stateAt.set(minute, { off, dyskinesia, tremor: tremorScore });
    symptoms.push({
      start: start.toISOString(),
      tremor: round2(tremor),
      tremor_low: round2(clamp(tremor - halfWidth, 0, 4)),
      tremor_high: round2(clamp(tremor + halfWidth, 0, 4)),
      dyskinesia: round2(dyskinesia),
      p_off: round2(off),
      p_dyskinetic: round2(dyskinesia),
      p_asleep: 0,
      tremor_score: round2(tremorScore),
      provisional: false,
    });
    // The interval's 10-second windows, scattered around it within its range.
    for (let second = 0; second < INTERVAL_MINUTES * 60; second += WINDOW_SECONDS) {
      const windowTremorValue = round2(clamp(tremor + random.normal() * halfWidth * 0.6, 0, 4));
      windowOffsets.push(minute * 60 + second);
      windowTremor.push(windowTremorValue);
      windowOff.push(round2(windowTremorValue / 4));
      windowDyskinesia.push(round2(clamp(dyskinesia + random.normal() * 0.03, 0, 1)));
      windowAsleep.push(0);
      windowTremorScore.push(round2(clamp(tremorScore + random.normal() * 0.2, 0, 2)));
    }
  }

  const checkIns: BackendSchemas['CheckIn'][] = [];
  for (const time of CHECK_IN_TIMES) {
    const requestedAt = at(day, time + Math.round(random.normal() * 15));
    if (requestedAt > until) continue;
    const answeredAt = new Date(requestedAt.getTime() + (2 + random.next() * 10) * MINUTE_MS);
    const answered = random.next() < 0.85 && answeredAt <= until;
    // The answer follows the state at the time, as a patient's roughly does.
    const minute = Math.floor(time / INTERVAL_MINUTES) * INTERVAL_MINUTES;
    const state = stateAt.get(minute);
    const kinesia = !state
      ? 0
      : state.off >= 0.5
        ? -Math.min(3, 1 + Math.round((state.off - 0.5) * 4))
        : state.dyskinesia >= 0.3
          ? 1
          : 0;
    checkIns.push({
      requested_at: requestedAt.toISOString(),
      answered_at: answered ? answeredAt.toISOString() : null,
      kinesia: answered ? kinesia : null,
      tremor: answered ? Math.round(state?.tremor ?? 0) : null,
      asleep: answered ? false : null,
    });
  }

  return {
    day,
    timezone: fakeTimeZone(),
    interval_minutes: INTERVAL_MINUTES,
    off_threshold: OFF_THRESHOLD,
    off_cutoff: OFF_THRESHOLD / 4,
    symptoms,
    doses,
    check_ins: checkIns,
    complete: at(addDays(day, 1), 0) <= until,
    windows: windowOffsets.length
      ? {
          start: at(day, 0).toISOString(),
          window_seconds: WINDOW_SECONDS,
          offsets: windowOffsets,
          tremor: windowTremor,
          p_off: windowOff,
          p_dyskinetic: windowDyskinesia,
          p_asleep: windowAsleep,
          tremor_score: windowTremorScore,
        }
      : null,
  };
}

/**
 * Daily OFF and dyskinesia time. The first week averages to the baseline and the
 * last 14 days to today's number, so the chart agrees with the tiles.
 */
export function simulateTrend(
  patient: FakePatient,
  profile: MonitoringProfile,
  range: MonitoringRange,
  days: number,
): BackendSchemas['MonitoringTrend'] {
  const { summary } = profile;
  const count = range.elapsedDays;
  const target = (index: number) => {
    if (index < BASELINE_DAYS) return summary.offHoursBaseline;
    const rampEnd = Math.max(BASELINE_DAYS, count - SUMMARY_DAYS);
    if (index >= rampEnd) return summary.offHours;
    const progress = (index - BASELINE_DAYS + 1) / (rampEnd - BASELINE_DAYS + 1);
    return summary.offHoursBaseline + (summary.offHours - summary.offHoursBaseline) * progress;
  };

  const all = Array.from({ length: count }, (_, index) => {
    const day = addDays(range.firstDay, index);
    const random = seededRandom(`${patient.id}:trend:${day}`);
    const wearTime = clamp(profile.wearShare + random.normal() * 0.08, 0.2, 1);
    return {
      day,
      offNoise: random.normal() * 0.35,
      dyskinesiaNoise: random.normal() * 0.25,
      wearTime: round2(wearTime),
      index,
    };
  });

  // Centre the noise within the first week and within the last 14 days, so their
  // averages come out exactly at the baseline and today's number.
  const centre = (rows: typeof all) => {
    const mean = rows.reduce((sum, row) => sum + row.offNoise, 0) / (rows.length || 1);
    for (const row of rows) row.offNoise -= mean;
  };
  centre(all.slice(0, Math.min(BASELINE_DAYS, count)));
  if (count >= BASELINE_DAYS + SUMMARY_DAYS) centre(all.slice(count - SUMMARY_DAYS));

  return {
    timezone: fakeTimeZone(),
    off_hours_baseline: count >= BASELINE_DAYS ? summary.offHoursBaseline : null,
    days: all.slice(-days).map((row) => {
      const enoughWear = row.wearTime >= MIN_WEAR_FOR_TREND;
      return {
        day: row.day,
        off_hours: enoughWear ? round2(Math.max(0, target(row.index) + row.offNoise)) : null,
        dyskinesia_hours: enoughWear
          ? round2(Math.max(0, summary.dyskinesiaHours + row.dyskinesiaNoise))
          : null,
        wear_time: row.wearTime,
      };
    }),
  };
}

/** The average tremor estimate from an hour before a dose to five hours after. */
export function simulateDoseResponse(
  patient: FakePatient,
  profile: MonitoringProfile,
  range: MonitoringRange,
  days: number,
): BackendSchemas['DoseResponse'] {
  const levodopa = levodopaOf(patient);
  const periodDays = Math.min(days, range.elapsedDays);
  const base = {
    period_days: periodDays,
    off_threshold: OFF_THRESHOLD,
  };
  if (!levodopa) {
    return { ...base, medicine_name: null, doses_counted: 0, points: [], baseline_points: null };
  }

  const times = levodopa.times.map(minutesFromTime);
  const gaps = times.slice(1).map((time, i) => time - (times[i] ?? time));
  const typicalGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 240;

  const curve = (effectHours: number, seed: string) => {
    const random = seededRandom(seed);
    const points: BackendSchemas['DoseResponsePoint'][] = [];
    for (let minutes = -60; minutes <= 300; minutes += 15) {
      // Before the dose, the previous one is wearing off.
      const effect = Math.min(
        1,
        doseEffect(minutes, profile.onsetMinutes, effectHours) +
          doseEffect(minutes + typicalGap, profile.onsetMinutes, effectHours),
      );
      const tremor =
        profile.offTremor -
        (profile.offTremor - profile.onTremor) * effect +
        random.normal() * 0.05;
      const halfWidth = 0.25 + 0.2 * (1 - Math.abs(2 * effect - 1));
      points.push({
        minutes,
        tremor: round2(clamp(tremor, 0, 4)),
        tremor_low: round2(clamp(tremor - halfWidth, 0, 4)),
        tremor_high: round2(clamp(tremor + halfWidth, 0, 4)),
      });
    }
    return points;
  };

  return {
    ...base,
    medicine_name: levodopa.name,
    doses_counted: Math.round(periodDays * times.length * (1 - profile.missedDoseShare)),
    points: curve(profile.effectHours, `${patient.id}:dose-response`),
    baseline_points:
      range.elapsedDays >= BASELINE_DAYS
        ? curve(profile.baselineEffectHours, `${patient.id}:dose-response:baseline`)
        : null,
  };
}
