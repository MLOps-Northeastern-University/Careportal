/**
 * The portal's own monitoring types. Screens use these, never the Backend's
 * shapes, so a change there is absorbed in ../api/mappers.ts.
 *
 * Scales: the tremor estimate is the MDS-UPDRS 0–4 scale; likelihoods and
 * shares are 0–1 fractions; durations are hours. Days are "YYYY-MM-DD" in the
 * patient's own time zone.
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
  tremor: number;
  tremorLow: number;
  tremorHigh: number;
  dyskinesia: number;
  /** The hour so far: scored again as the hour goes on, until it ends. */
  provisional: boolean;
}

/**
 * The model's judgement of every worn 10-second window through the day, on the tremor
 * scale: what the timeline shows when zoomed in. Offsets are seconds from the day's start.
 */
export interface WindowScores {
  windowSeconds: number;
  offsets: number[];
  tremor: number[];
}

export interface DoseEvent {
  medicineName: string;
  /** "HH:MM", or null for a dose taken outside the schedule. */
  scheduledFor: string | null;
  /** Null when it wasn't logged (yet). */
  takenAt: Date | null;
}

export interface CheckIn {
  requestedAt: Date;
  answeredAt: Date | null;
}

/** Everything the watch and app recorded through one day. */
export interface MonitoringDay {
  day: string;
  timezone: string;
  intervalMinutes: number;
  offThreshold: number;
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
