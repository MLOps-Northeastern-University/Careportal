/**
 * A visit: what a clinician rates and checks in one consultation, in clinic or by
 * video. The portal's own types; the Backend's shapes stay in ../api.
 *
 * Built from the MDS-UPDRS (Goetz et al., 2008) and the AAN Parkinson disease
 * quality measures (2020). The MDS-UPDRS is © the International Parkinson and
 * Movement Disorder Society: the portal records scores, not its item wording.
 */

export type VisitSetting = 'clinic' | 'video';
export type MedicationState = 'on' | 'off';
export type DyskinesiaDuringExam = 'none' | 'present' | 'interfered';
export type Concern = 'not_asked' | 'no_concern' | 'concern';
export type Referral = 'physiotherapy' | 'occupational_therapy' | 'speech_therapy';
export type ScreeningTopic = 'mood' | 'psychosis' | 'impulse_control' | 'sleep' | 'cognition';

export interface BloodPressure {
  systolic: number;
  diastolic: number;
}

export interface VisitInput {
  visitedAt: Date;
  setting: VisitSetting;
  medicationState: MedicationState;
  lastDoseAt: Date | null;
  updrsPart3Total: number | null;
  restTremorScore: number | null;
  dyskinesiaDuringExam: DyskinesiaDuringExam | null;
  offHoursPerDay: number | null;
  dyskinesiaHoursPerDay: number | null;
  hoehnYahr: number | null;
  fallsSinceLastVisit: number | null;
  freezingOfGait: boolean | null;
  bpLying: BloodPressure | null;
  bpStanding: BloodPressure | null;
  screening: Record<ScreeningTopic, Concern>;
  mocaScore: number | null;
  exerciseAdvised: boolean;
  referrals: Referral[];
  plan: string;
  nextVisitOn: string | null;
  /** The visit note: what happened and what was found, in the clinician's words. */
  note: string;
}

/** Any of a visit's fields, saved while it's in progress. ON or OFF may not be known yet. */
export type VisitChanges = Partial<Omit<VisitInput, 'medicationState'>> & {
  medicationState?: MedicationState | null;
};

/** Who started a visit, and when. Every visit has them. */
interface VisitStarted {
  id: string;
  startedAt: Date;
  startedByName: string;
}

/** A visit being filled in: by a nurse taking the intake, then the doctor. */
export interface VisitInProgress extends Omit<VisitInput, 'medicationState'>, VisitStarted {
  status: 'in_progress';
  medicationState: MedicationState | null;
  signedAt: null;
  clinicianName: null;
}

/** A visit a doctor has signed. It never changes; corrections go in a note. */
export interface SignedVisit extends VisitInput, VisitStarted {
  status: 'signed';
  signedAt: Date;
  /** The doctor who signed it. */
  clinicianName: string;
}

export type Visit = VisitInProgress | SignedVisit;

export const isSigned = (visit: Visit): visit is SignedVisit => visit.status === 'signed';
export const isInProgress = (visit: Visit): visit is VisitInProgress =>
  visit.status === 'in_progress';

/**
 * What only a doctor enters: the motor exam, the plan and referrals. A nurse can
 * start a visit and take everything else; the doctor rates and signs.
 */
export const DOCTOR_ONLY_FIELDS = [
  'updrsPart3Total',
  'restTremorScore',
  'dyskinesiaDuringExam',
  'hoehnYahr',
  'plan',
  'referrals',
] as const satisfies readonly (keyof VisitInput)[];

/** The changes a role may save: everything for a doctor; no doctor-only fields for a nurse. */
export function changesFor(role: 'nurse' | 'doctor', changes: VisitChanges): VisitChanges {
  if (role === 'doctor') return changes;
  const allowed = { ...changes };
  for (const field of DOCTOR_ONLY_FIELDS) delete allowed[field];
  return allowed;
}

export const SETTING_LABELS: Record<VisitSetting, string> = {
  clinic: 'In clinic',
  video: 'Video',
};

export const MEDICATION_STATE_LABELS: Record<MedicationState, string> = {
  on: 'ON',
  off: 'OFF',
};

/** MDS-UPDRS rating words, 0 to 4. */
export const RATING_WORDS = ['Normal', 'Slight', 'Mild', 'Moderate', 'Severe'] as const;

export const DYSKINESIA_LABELS: Record<DyskinesiaDuringExam, string> = {
  none: 'None',
  present: 'Present',
  interfered: 'Interfered with ratings',
};

/** Modified Hoehn and Yahr stages, with what each means in a few words. */
export const HOEHN_YAHR_STAGES: { value: number; meaning: string; label: string }[] = [
  { value: 1, meaning: 'One side only' },
  { value: 1.5, meaning: 'One side and the trunk' },
  { value: 2, meaning: 'Both sides, balance intact' },
  { value: 2.5, meaning: 'Both sides, recovers on pull test' },
  { value: 3, meaning: 'Balance impaired, independent' },
  { value: 4, meaning: 'Severe disability, can stand and walk' },
  { value: 5, meaning: 'Wheelchair or bed unless helped' },
].map((stage) => ({ ...stage, label: `${stage.value} · ${stage.meaning}` }));

/** What a clinician should ask about each year (AAN 2020), in the order asked. */
export const SCREENING_TOPICS: { key: ScreeningTopic; label: string; short: string }[] = [
  { key: 'mood', label: 'Mood: depression, anxiety, apathy', short: 'Mood' },
  { key: 'psychosis', label: 'Hallucinations or psychosis', short: 'Hallucinations' },
  {
    key: 'impulse_control',
    label: 'Impulse control (gambling, spending, eating)',
    short: 'Impulse control',
  },
  { key: 'sleep', label: 'Sleep, including acting out dreams', short: 'Sleep' },
  { key: 'cognition', label: 'Memory and thinking', short: 'Memory' },
];

export const CONCERN_LABELS: Record<Concern, string> = {
  not_asked: 'Not asked',
  no_concern: 'No concerns',
  concern: 'Concern',
};

export const REFERRAL_LABELS: Record<Referral, string> = {
  physiotherapy: 'Physiotherapy',
  occupational_therapy: 'Occupational therapy',
  speech_therapy: 'Speech and language therapy',
};

/** The consensus definition: a fall of 20 systolic or 10 diastolic within 3 minutes of standing. */
export const ORTHOSTATIC_DROP = { systolic: 20, diastolic: 10 } as const;

export interface OrthostaticResult {
  systolicDrop: number;
  diastolicDrop: number;
  orthostatic: boolean;
}

/** The blood pressure drop on standing, or null without both readings. */
export function orthostaticDrop(
  lying: BloodPressure | null,
  standing: BloodPressure | null,
): OrthostaticResult | null {
  if (!lying || !standing) return null;
  const systolicDrop = lying.systolic - standing.systolic;
  const diastolicDrop = lying.diastolic - standing.diastolic;
  return {
    systolicDrop,
    diastolicDrop,
    orthostatic:
      systolicDrop >= ORTHOSTATIC_DROP.systolic || diastolicDrop >= ORTHOSTATIC_DROP.diastolic,
  };
}

/** "32 OFF": the Part III total with the medication state it was taken in. */
export function describeMotorScore(
  visit: Pick<SignedVisit, 'updrsPart3Total' | 'medicationState'>,
) {
  if (visit.updrsPart3Total === null) return null;
  return `${visit.updrsPart3Total} ${MEDICATION_STATE_LABELS[visit.medicationState]}`;
}

/** Concerns raised at the visit, by short topic name: "Sleep", "Mood". */
export function concernsRaised(visit: Pick<Visit, 'screening'>): string[] {
  return SCREENING_TOPICS.filter((t) => visit.screening[t.key] === 'concern').map((t) => t.short);
}
