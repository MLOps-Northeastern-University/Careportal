import { formatHours, formatPercent } from '@/lib/format';
import type { PatientFlag } from './patient';

/**
 * How urgent a flag is. The list filters and sorts by group:
 * - needs_review: symptoms or adherence changed, a clinician should look
 * - data_issue: the data can't be trusted yet (watch not worn, not synced)
 * - stable: nothing changed against the patient's own baseline
 */
export type FlagGroup = 'needs_review' | 'data_issue' | 'stable';

/** Spoken by screen readers before the flag text, since the coloured dot alone can't be seen. */
export const FLAG_GROUP_LABELS: Record<FlagGroup, string> = {
  needs_review: 'Needs review',
  data_issue: 'Data issue',
  stable: 'Stable',
};

interface FlagDefinition {
  group: FlagGroup;
  /** The text shown in the list. `value` is missing when the Backend doesn't send one. */
  describe: (value: number | undefined) => string;
}

/**
 * Every flag the portal knows. To support a new kind, add an entry here and nothing else.
 * Units: time in hours, shares as a 0–1 fraction.
 */
const FLAG_DEFINITIONS = {
  off_time_increase: {
    group: 'needs_review',
    describe: (hours) =>
      hours === undefined ? 'Off time up' : `Off time up ${formatHours(hours)} a day`,
  },
  dyskinesia_time: {
    group: 'needs_review',
    describe: (hours) =>
      hours === undefined ? 'Dyskinesia increased' : `Dyskinesia ${formatHours(hours)} a day`,
  },
  doses_not_logged: {
    group: 'needs_review',
    describe: (share) =>
      share === undefined ? 'Doses not logged' : `${formatPercent(share)} of doses not logged`,
  },
  fall_reported: {
    group: 'needs_review',
    describe: () => 'Fall reported',
  },
  low_wear_time: {
    group: 'data_issue',
    describe: (share) =>
      share === undefined
        ? 'Watch not worn enough'
        : `Watch worn ${formatPercent(share)} this week`,
  },
  not_synced: {
    group: 'data_issue',
    describe: (days) =>
      days === undefined ? 'Not synced recently' : `Not synced for ${days} days`,
  },
  stable: {
    group: 'stable',
    describe: () => 'Stable against baseline',
  },
} satisfies Record<string, FlagDefinition>;

export type KnownFlagKind = keyof typeof FLAG_DEFINITIONS;

export interface DescribedFlag {
  group: FlagGroup;
  text: string;
  /** False for a kind the portal doesn't know yet, e.g. one the Backend added later. */
  known: boolean;
}

function isKnownKind(kind: string): kind is KnownFlagKind {
  return Object.hasOwn(FLAG_DEFINITIONS, kind);
}

/** What to show for a flag. An unknown kind still shows, as "Needs review", so nothing is hidden. */
export function describeFlag(flag: PatientFlag): DescribedFlag {
  if (!isKnownKind(flag.kind)) {
    return { group: 'needs_review', text: 'Needs review', known: false };
  }
  const definition: FlagDefinition = FLAG_DEFINITIONS[flag.kind];
  return { group: definition.group, text: definition.describe(flag.value), known: true };
}
