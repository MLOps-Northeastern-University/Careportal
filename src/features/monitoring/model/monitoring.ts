/**
 * The portal's own monitoring types. Screens use these, never the Backend's
 * shapes, so a change there is absorbed in ../api/mappers.ts.
 *
 * Scales: likelihoods (OFF, dyskinetic, asleep) and shares are 0–1 fractions; the
 * tremor estimate is the diary's 0–2 (none, slight, severe); durations are hours.
 * Days are "YYYY-MM-DD" in the patient's own time zone. The dose response still
 * uses the older 0–4 scale (the OFF likelihood times 4).
 */

export type Wrist = 'left' | 'right';

/** Headline numbers over the last `periodDays` days. Null means not enough data yet. */
export interface MonitoringSummary {
  periodDays: number;
  offHoursPerDay: number | null;
  /** OFF hours a day over the first week of monitoring, to compare against. */
  offHoursBaseline: number | null;
  dyskinesiaHoursPerDay: number | null;
  doseAdherence: number | null;
  wearTime: number | null;
  watchWrist: Wrist | null;
  lastSyncedAt: Date | null;
  timezone: string;
  firstDay: string | null;
  lastDay: string | null;
}

/** The model's estimate for one interval while the watch was worn. */
export interface SymptomInterval {
  start: Date;
  /** The chance of being OFF (and awake), 0–1. */
  off: number;
  /** The model's spread around it, 0–1. */
  offLow: number;
  offHigh: number;
  /** The chance of dyskinesia (and awake), 0–1; null when the model doesn't give it. */
  dyskinesia: number | null;
  /** The chance of being asleep, 0–1; null when the model doesn't give it. */
  asleep: number | null;
  /** The expected diary tremor, 0 (none) to 2 (severe); null when the model doesn't give it. */
  tremor: number | null;
  /** The hour so far: scored again as the hour goes on, until it ends. */
  provisional: boolean;
}

/**
 * The model's judgement of every worn 10-second window through the day, each output on the
 * intervals' scale: what the timeline shows when zoomed in. Offsets are seconds from the day's
 * start. A null is a window whose model doesn't give that output.
 */
export interface WindowScores {
  windowSeconds: number;
  offsets: number[];
  off: number[];
  dyskinesia: (number | null)[];
  asleep: (number | null)[];
  tremor: (number | null)[];
}

export interface DoseEvent {
  medicineName: string;
  /** "HH:MM", or null for a dose taken outside the schedule. */
  scheduledFor: string | null;
  /** Null when it wasn't logged (yet). */
  takenAt: Date | null;
  /** The patient pressed Skip for it. */
  skipped: boolean;
}

export interface CheckIn {
  requestedAt: Date;
  answeredAt: Date | null;
  /** What the patient answered: kinesia -3 (severe akinesia) to 3 (severe dyskinesia). */
  kinesia: number | null;
  /** Tremor 0 (none) to 2 (severe). */
  tremor: number | null;
  /** They said they were asleep. */
  asleep: boolean | null;
}

/** Everything the watch and app recorded through one day. */
export interface MonitoringDay {
  day: string;
  timezone: string;
  intervalMinutes: number;
  /** The OFF line, on the OFF likelihood (0–1). */
  offCutoff: number;
  symptoms: SymptomInterval[];
  doses: DoseEvent[];
  checkIns: CheckIn[];
  /** False while the day is still going. */
  complete: boolean;
  /** Null when no hour of the day was scored window by window (e.g. only by the phone). */
  windows: WindowScores | null;
}

export interface TrendDay {
  day: string;
  /** Null when the watch was worn too little to tell. */
  offHours: number | null;
  dyskinesiaHours: number | null;
  wearTime: number;
}

export interface MonitoringTrend {
  timezone: string;
  offHoursBaseline: number | null;
  days: TrendDay[];
}

export interface DoseResponsePoint {
  /** From the dose: negative before it. */
  minutes: number;
  tremor: number;
  tremorLow: number;
  tremorHigh: number;
}

/** The average tremor estimate in the hours around a dose of the main Parkinson's medicine. */
export interface DoseResponse {
  medicineName: string | null;
  periodDays: number;
  dosesCounted: number;
  offThreshold: number;
  points: DoseResponsePoint[];
  /** The same over the first week, to compare against. Null until a week has passed. */
  baselinePoints: DoseResponsePoint[] | null;
}

/** One stored watch chunk, without its samples. */
export interface RawChunk {
  clientId: string;
  start: Date;
  end: Date;
  samples: number;
  rateHz: number;
  wornMinutes: number;
  receivedAt: Date;
}

/**
 * The newest raw wrist movement, in g. Each point is the average of the samples in its `intervalMs`
 * (40 ms, 25 a second, up to an hour; longer for longer windows). A stretch with no chunk is null.
 */
export interface RawMovement {
  wrist: string | null;
  rateHz: number;
  intervalMs: number;
  start: Date;
  x: (number | null)[];
  y: (number | null)[];
  z: (number | null)[];
  /** The chunks used, newest last. */
  chunks: RawChunk[];
}
