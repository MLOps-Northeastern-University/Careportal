import type { Wrist } from '../model/monitoring';

/**
 * How each synthetic patient's Parkinson's behaves in the fake API. The headline
 * numbers match their flag in the patient list (patients/mocks/fixtures.ts), so
 * the list, the tiles and the charts tell the same story. Not real people.
 */
export interface MonitoringProfile {
  /** The headline numbers, as the summary endpoint returns them. */
  summary: {
    offHours: number;
    offHoursBaseline: number;
    dyskinesiaHours: number;
    doseAdherence: number;
    wearTime: number;
  };
  wrist: Wrist;
  /** How long ago the watch last synced, while monitoring runs. */
  syncedMinutesAgo: number;

  // For the simulated days and dose response.
  /** Tremor estimate (0–4) with no medicine working. */
  offTremor: number;
  /** Tremor estimate at a dose's full effect. */
  onTremor: number;
  /** Minutes from a levodopa dose to its full effect. */
  onsetMinutes: number;
  /** How long a dose works now, in hours. */
  effectHours: number;
  /** How long it worked in the first week. Shorter now means wearing-off. */
  baselineEffectHours: number;
  /** Dyskinesia likelihood at a dose's peak (0–1). */
  peakDyskinesia: number;
  missedDoseShare: number;
  /** Share of waking hours with the watch on. */
  wearShare: number;
}

const STABLE: MonitoringProfile = {
  summary: {
    offHours: 1.4,
    offHoursBaseline: 1.5,
    dyskinesiaHours: 0.4,
    doseAdherence: 0.98,
    wearTime: 0.94,
  },
  wrist: 'left',
  syncedMinutesAgo: 12,
  offTremor: 2.8,
  onTremor: 0.6,
  onsetMinutes: 40,
  effectHours: 4.2,
  baselineEffectHours: 4.2,
  peakDyskinesia: 0.25,
  missedDoseShare: 0.02,
  wearShare: 0.94,
};

/** By patient id, matching the seed patients. Anyone else behaves like STABLE. */
const PROFILES: Record<string, MonitoringProfile> = {
  // Maria Alvarez: doses wear off an hour sooner than in her first week.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01': {
    summary: {
      offHours: 3.5,
      offHoursBaseline: 2.2,
      dyskinesiaHours: 0.7,
      doseAdherence: 1,
      wearTime: 0.92,
    },
    wrist: 'right',
    syncedMinutesAgo: 6,
    offTremor: 3.4,
    onTremor: 0.4,
    onsetMinutes: 35,
    effectHours: 2.9,
    baselineEffectHours: 3.9,
    peakDyskinesia: 0.55,
    missedDoseShare: 0,
    wearShare: 0.92,
  },
  // Daniel Okafor: strong peak-dose dyskinesia.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02': {
    summary: {
      offHours: 1.3,
      offHoursBaseline: 1.4,
      dyskinesiaHours: 3.1,
      doseAdherence: 0.96,
      wearTime: 0.9,
    },
    wrist: 'left',
    syncedMinutesAgo: 3,
    offTremor: 2.6,
    onTremor: 0.3,
    onsetMinutes: 30,
    effectHours: 3,
    baselineEffectHours: 3.1,
    peakDyskinesia: 0.95,
    missedDoseShare: 0.04,
    wearShare: 0.9,
  },
  // Helen Brooks: misses about 3 doses in 10.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03': {
    summary: {
      offHours: 2.9,
      offHoursBaseline: 2.3,
      dyskinesiaHours: 0.4,
      doseAdherence: 0.71,
      wearTime: 0.88,
    },
    wrist: 'right',
    syncedMinutesAgo: 25,
    offTremor: 3,
    onTremor: 0.7,
    onsetMinutes: 45,
    effectHours: 4,
    baselineEffectHours: 4,
    peakDyskinesia: 0.3,
    missedDoseShare: 0.29,
    wearShare: 0.88,
  },
  // Thomas Weber: wears the watch about half the time.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04': {
    summary: {
      offHours: 2,
      offHoursBaseline: 1.9,
      dyskinesiaHours: 0.5,
      doseAdherence: 0.93,
      wearTime: 0.54,
    },
    wrist: 'left',
    syncedMinutesAgo: 140,
    offTremor: 2.9,
    onTremor: 0.6,
    onsetMinutes: 40,
    effectHours: 3.8,
    baselineEffectHours: 3.9,
    peakDyskinesia: 0.3,
    missedDoseShare: 0.07,
    wearShare: 0.54,
  },
  // Rajesh Iyer and Ana Lima: stable.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e05': {
    ...STABLE,
    summary: { ...STABLE.summary, offHours: 1.6, offHoursBaseline: 1.7 },
    wrist: 'right',
  },
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e06': {
    ...STABLE,
    summary: { ...STABLE.summary, offHours: 1.2, offHoursBaseline: 1.3, doseAdherence: 1 },
    syncedMinutesAgo: 8,
  },
  // Walter Kim: finished monitoring, stable throughout.
  '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09': {
    ...STABLE,
    summary: { ...STABLE.summary, offHours: 1.9, offHoursBaseline: 2, doseAdherence: 0.95 },
  },
};

export function monitoringProfile(patientId: string): MonitoringProfile {
  return PROFILES[patientId] ?? STABLE;
}
