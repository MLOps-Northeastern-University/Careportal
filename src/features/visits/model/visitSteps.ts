import { formatHours } from '@/lib/format';
import { MEDICATION_STATE_LABELS, SETTING_LABELS, SCREENING_TOPICS } from './visit';
import type { VisitDraft, VisitErrors } from './visitForm';

/**
 * The record-visit form in steps, in the order a consultation runs. Only the first
 * is needed; a doctor can save from any step, or skip what wasn't assessed.
 */
export type VisitStepId = 'visit' | 'motor' | 'daily' | 'pressure' | 'checks' | 'plan' | 'review';

export interface VisitStep {
  id: VisitStepId;
  title: string;
  description: string;
  /** The form fields on this step, for finding the step an error is on. */
  fields: readonly (keyof VisitErrors)[];
}

export const VISIT_STEPS: readonly VisitStep[] = [
  {
    id: 'visit',
    title: 'Visit',
    description:
      'When and where, and whether their medicine was working. Every score depends on it.',
    fields: ['date', 'time', 'setting', 'medicationState', 'lastDoseTime'],
  },
  {
    id: 'motor',
    title: 'Motor exam',
    description:
      "MDS-UPDRS Part III and Hoehn and Yahr. Leave out what a video visit can't examine.",
    fields: ['updrsPart3Total', 'restTremorScore', 'dyskinesiaDuringExam', 'hoehnYahr'],
  },
  {
    id: 'daily',
    title: 'Daily life and falls',
    description: 'From MDS-UPDRS Part IV, as the patient and carer describe a usual day.',
    fields: ['offHoursPerDay', 'dyskinesiaHoursPerDay', 'fallsSinceLastVisit', 'freezingOfGait'],
  },
  {
    id: 'pressure',
    title: 'Blood pressure',
    description: 'Lying, then standing. A drop on standing makes falls more likely.',
    fields: ['bpLying', 'bpStanding'],
  },
  {
    id: 'checks',
    title: 'Yearly checks',
    description:
      "The yearly checks in the AAN Parkinson's quality measures. Concerns show on the patient's page.",
    fields: ['mocaScore'],
  },
  {
    id: 'plan',
    title: 'Plan and note',
    description: 'What happened, in your words, and what happens next.',
    fields: ['note', 'plan', 'nextVisitOn'],
  },
  {
    id: 'review',
    title: 'Review and save',
    description: 'Check the visit before saving. Recorded visits don’t change afterwards.',
    fields: [],
  },
];

/** The first step with an error on it, to open when saving fails. */
export function firstStepWithError(errors: VisitErrors): VisitStepId | undefined {
  return VISIT_STEPS.find((step) => step.fields.some((field) => errors[field]))?.id;
}

export function errorsOnStep(step: VisitStepId, errors: VisitErrors): VisitErrors {
  const fields = VISIT_STEPS.find((s) => s.id === step)?.fields ?? [];
  return Object.fromEntries(fields.filter((f) => errors[f]).map((f) => [f, errors[f]]));
}

const filled = (text: string) => text.trim() !== '';
const join = (parts: (string | false | null)[]) => parts.filter(Boolean).join(' · ') || null;

/**
 * A few words on what's been entered on a step, for the step list, or null when
 * nothing has been. The first step always has the time and place.
 */
export function stepSummary(step: VisitStepId, draft: VisitDraft): string | null {
  switch (step) {
    case 'visit':
      return join([
        SETTING_LABELS[draft.setting],
        draft.medicationState ? MEDICATION_STATE_LABELS[draft.medicationState] : 'ON or OFF?',
      ]);
    case 'motor':
      return join([
        filled(draft.updrsPart3Total) && `Part III ${draft.updrsPart3Total.trim()}`,
        filled(draft.restTremorScore) && `tremor ${draft.restTremorScore}`,
        filled(draft.hoehnYahr) && `H&Y ${draft.hoehnYahr}`,
      ]);
    case 'daily': {
      const falls = Number(draft.fallsSinceLastVisit);
      return join([
        filled(draft.offHoursPerDay) && `OFF ${hours(draft.offHoursPerDay)}`,
        filled(draft.dyskinesiaHoursPerDay) && `dyskinesia ${hours(draft.dyskinesiaHoursPerDay)}`,
        filled(draft.fallsSinceLastVisit) &&
          (falls === 1 ? '1 fall' : `${draft.fallsSinceLastVisit.trim()} falls`),
        draft.freezingOfGait === 'yes' && 'freezing',
      ]);
    }
    case 'pressure': {
      const lying = filled(draft.lyingSystolic) || filled(draft.lyingDiastolic);
      const standing = filled(draft.standingSystolic) || filled(draft.standingDiastolic);
      if (!lying && !standing) return null;
      const reading = (s: string, d: string) => `${s.trim() || '?'}/${d.trim() || '?'}`;
      return [
        lying ? reading(draft.lyingSystolic, draft.lyingDiastolic) : '–',
        standing ? reading(draft.standingSystolic, draft.standingDiastolic) : '–',
      ].join(' → ');
    }
    case 'checks': {
      const asked = SCREENING_TOPICS.filter((t) => draft.screening[t.key] !== 'not_asked').length;
      const concerns = SCREENING_TOPICS.filter((t) => draft.screening[t.key] === 'concern').length;
      return join([
        asked > 0 && `${asked} asked`,
        concerns > 0 && (concerns === 1 ? '1 concern' : `${concerns} concerns`),
        filled(draft.mocaScore) && `MoCA ${draft.mocaScore.trim()}`,
        draft.referrals.length > 0 &&
          (draft.referrals.length === 1 ? '1 referral' : `${draft.referrals.length} referrals`),
      ]);
    }
    case 'plan':
      return join([
        filled(draft.note) && 'Note',
        filled(draft.plan) && 'plan',
        filled(draft.nextVisitOn) && 'next visit set',
      ]);
    case 'review':
      return null;
  }
}

function hours(text: string) {
  const n = Number(text);
  return Number.isFinite(n) ? formatHours(n) : `${text.trim()} h`;
}

/** The date `months` after a YYYY-MM-DD date, for the next visit shortcuts. */
export function monthsAfter(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return '';
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  // 31 January plus a month is the end of February, not 3 March.
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}
