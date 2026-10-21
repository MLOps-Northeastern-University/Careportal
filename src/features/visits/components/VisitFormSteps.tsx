import {
  ArrowRightIcon,
  Building2Icon,
  LockIcon,
  TriangleAlertIcon,
  VideoIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatDate } from '@/lib/format';
import {
  CONCERN_LABELS,
  DYSKINESIA_LABELS,
  HOEHN_YAHR_STAGES,
  ORTHOSTATIC_DROP,
  orthostaticDrop,
  RATING_WORDS,
  REFERRAL_LABELS,
  SCREENING_TOPICS,
  type Concern,
  type Referral,
  type SignedVisit,
  type VisitInProgress,
  type VisitInput,
} from '../model/visit';
import { NOTE_MAX_LENGTH } from '../model/note';
import { PLAN_MAX_LENGTH, type VisitDraft, type VisitErrors } from '../model/visitForm';
import { monthsAfter, VISIT_STEPS, type VisitStepId } from '../model/visitSteps';
import { VisitDetails } from './VisitDetails';
import {
  BloodPressureCard,
  ChoiceCards,
  NumberField,
  Segmented,
  type FieldProps,
} from './visitFormParts';

export interface StepProps {
  /** The form's id, which every field id starts with. */
  id: string;
  draft: VisitDraft;
  errors: VisitErrors;
  set: (change: Partial<VisitDraft>) => void;
  field: (name: keyof VisitErrors) => FieldProps;
  /** The doctor's fields (DOCTOR_ONLY_FIELDS) are read-only for this person: a nurse. */
  locked: boolean;
}

/** Why a nurse can see but not change the doctor's part of a visit. */
function DoctorOnly({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">
      <LockIcon aria-hidden="true" className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function VisitStep({ id, draft, errors, set, field }: StepProps) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.date)}>
          <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
          <Input
            {...field('date')}
            type="date"
            value={draft.date}
            onChange={(e) => set({ date: e.target.value })}
          />
          <FieldError>{errors.date}</FieldError>
        </Field>
        <Field data-invalid={Boolean(errors.time)}>
          <FieldLabel htmlFor={`${id}-time`}>Time of the exam</FieldLabel>
          <Input
            {...field('time')}
            type="time"
            value={draft.time}
            onChange={(e) => set({ time: e.target.value })}
          />
          <FieldError>{errors.time}</FieldError>
        </Field>
      </div>
      <ChoiceCards
        legend="Where"
        name={`${id}-setting`}
        value={draft.setting}
        options={[
          { value: 'clinic', label: 'In clinic', icon: Building2Icon },
          {
            value: 'video',
            label: 'Video',
            icon: VideoIcon,
            description: "Rigidity and balance can't be examined.",
          },
        ]}
        onChange={(v) => set({ setting: v as VisitDraft['setting'] })}
      />
      <ChoiceCards
        legend="During the exam"
        name={`${id}-medicationState`}
        value={draft.medicationState}
        error={errors.medicationState}
        options={[
          { value: 'on', label: 'ON', description: 'Medicine working, symptoms controlled' },
          { value: 'off', label: 'OFF', description: 'Medicine worn off, symptoms back' },
        ]}
        onChange={(v) => set({ medicationState: v as VisitDraft['medicationState'] })}
      />
      <Field data-invalid={Boolean(errors.lastDoseTime)} className="sm:max-w-xs">
        <FieldLabel htmlFor={`${id}-lastDoseTime`}>Last dose</FieldLabel>
        <Input
          {...field('lastDoseTime')}
          type="time"
          value={draft.lastDoseTime}
          onChange={(e) => set({ lastDoseTime: e.target.value })}
        />
        <FieldDescription>
          Their last Parkinson&apos;s medicine, the same day before the exam.
        </FieldDescription>
        <FieldError>{errors.lastDoseTime}</FieldError>
      </Field>
    </>
  );
}

export function MotorStep({ draft, errors, set, field, locked }: StepProps) {
  return (
    <>
      {locked && <DoctorOnly>The doctor rates the motor exam.</DoctorOnly>}
      {/* A disabled fieldset disables every control in it, so none can be changed. */}
      <fieldset disabled={locked} className="space-y-6 disabled:opacity-70">
        <NumberField
          label="Part III total"
          unit="of 132"
          className="sm:max-w-xs"
          field={field('updrsPart3Total')}
          value={draft.updrsPart3Total}
          error={errors.updrsPart3Total}
          onChange={(v) => set({ updrsPart3Total: v })}
        />
        <Segmented
          legend="Rest tremor, most affected limb (3.17)"
          description="Rated before looking at the watch, so the watch can be checked against it."
          value={draft.restTremorScore}
          options={RATING_WORDS.map((word, score) => ({
            value: String(score),
            label: `${score} · ${word}`,
          }))}
          onChange={(v) => set({ restTremorScore: v })}
        />
        <Segmented
          legend="Dyskinesia during the exam"
          value={draft.dyskinesiaDuringExam}
          options={Object.entries(DYSKINESIA_LABELS).map(([value, label]) => ({ value, label }))}
          onChange={(v) => set({ dyskinesiaDuringExam: v as VisitDraft['dyskinesiaDuringExam'] })}
        />
        <FieldSet>
          <FieldLegend variant="label">Hoehn and Yahr stage</FieldLegend>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Hoehn and Yahr stage"
            className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2"
            spacing={2}
            value={draft.hoehnYahr}
            onValueChange={(v) => set({ hoehnYahr: v })}
          >
            {HOEHN_YAHR_STAGES.map((stage) => (
              <ToggleGroupItem
                key={stage.value}
                value={String(stage.value)}
                aria-label={stage.label}
                className="h-auto justify-start gap-3 px-3 py-2 text-left data-[state=on]:border-primary/40 data-[state=on]:bg-primary-wash"
              >
                <span className="w-7 shrink-0 text-base font-semibold tabular-nums">
                  {stage.value}
                </span>
                <span className="text-sm font-normal whitespace-normal">{stage.meaning}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </FieldSet>
      </fieldset>
    </>
  );
}

export function DailyStep({ draft, errors, set, field }: StepProps) {
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <NumberField
          label="OFF time"
          unit="h a day"
          decimal
          field={field('offHoursPerDay')}
          value={draft.offHoursPerDay}
          error={errors.offHoursPerDay}
          onChange={(v) => set({ offHoursPerDay: v })}
        />
        <NumberField
          label="Dyskinesia"
          unit="h a day"
          decimal
          field={field('dyskinesiaHoursPerDay')}
          value={draft.dyskinesiaHoursPerDay}
          error={errors.dyskinesiaHoursPerDay}
          onChange={(v) => set({ dyskinesiaHoursPerDay: v })}
        />
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        The watch estimates both; these are what the patient reports.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        <NumberField
          label="Falls since the last visit"
          field={field('fallsSinceLastVisit')}
          value={draft.fallsSinceLastVisit}
          error={errors.fallsSinceLastVisit}
          onChange={(v) => set({ fallsSinceLastVisit: v })}
        />
        <Segmented
          legend="Freezing of gait"
          value={draft.freezingOfGait}
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
          ]}
          onChange={(v) => set({ freezingOfGait: v as VisitDraft['freezingOfGait'] })}
        />
      </div>
    </>
  );
}

/** Both blood pressure numbers as typed, if they're whole numbers. */
function numbersOf(systolic: string, diastolic: string) {
  if (!/^\d+$/.test(systolic.trim()) || !/^\d+$/.test(diastolic.trim())) return null;
  return { systolic: Number(systolic), diastolic: Number(diastolic) };
}

export function PressureStep({ id, draft, errors, set }: StepProps) {
  const drop = orthostaticDrop(
    numbersOf(draft.lyingSystolic, draft.lyingDiastolic),
    numbersOf(draft.standingSystolic, draft.standingDiastolic),
  );

  return (
    <>
      <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <BloodPressureCard
          legend="Lying, after 5 minutes"
          idBase={`${id}-bpLying`}
          systolic={draft.lyingSystolic}
          diastolic={draft.lyingDiastolic}
          error={errors.bpLying}
          onChange={(s, d) => set({ lyingSystolic: s, lyingDiastolic: d })}
        />
        <ArrowRightIcon
          aria-hidden="true"
          className="mx-auto size-5 rotate-90 text-muted-foreground sm:rotate-0"
        />
        <BloodPressureCard
          legend="Standing, after 3 minutes"
          idBase={`${id}-bpStanding`}
          systolic={draft.standingSystolic}
          diastolic={draft.standingDiastolic}
          error={errors.bpStanding}
          onChange={(s, d) => set({ standingSystolic: s, standingDiastolic: d })}
        />
      </div>
      <p
        role="status"
        className={
          drop?.orthostatic
            ? 'flex items-start gap-2 rounded-lg bg-warning-wash p-3 text-sm text-warning'
            : 'rounded-lg bg-muted p-3 text-sm text-muted-foreground'
        }
      >
        {drop?.orthostatic && (
          <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        )}
        {drop
          ? `Drops ${drop.systolicDrop}/${drop.diastolicDrop} on standing. ${
              drop.orthostatic
                ? `That meets orthostatic hypotension (${ORTHOSTATIC_DROP.systolic} systolic or ${ORTHOSTATIC_DROP.diastolic} diastolic).`
                : 'Not orthostatic hypotension.'
            }`
          : `With both readings, the drop on standing shows here. ${ORTHOSTATIC_DROP.systolic} systolic or ${ORTHOSTATIC_DROP.diastolic} diastolic is orthostatic hypotension.`}
      </p>
    </>
  );
}

export function ChecksStep({ id, draft, errors, set, field, locked }: StepProps) {
  const toggleReferral = (r: Referral, on: boolean) =>
    set({ referrals: on ? [...draft.referrals, r] : draft.referrals.filter((x) => x !== r) });

  return (
    <>
      <div className="divide-y rounded-lg border">
        {SCREENING_TOPICS.map((topic) => (
          <div
            key={topic.key}
            className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
          >
            <span id={`${id}-screen-${topic.key}`} className="text-sm">
              {topic.label}
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-labelledby={`${id}-screen-${topic.key}`}
              value={draft.screening[topic.key]}
              onValueChange={(v) =>
                v && set({ screening: { ...draft.screening, [topic.key]: v as Concern } })
              }
            >
              {(Object.keys(CONCERN_LABELS) as Concern[]).map((c) => (
                <ToggleGroupItem
                  key={c}
                  value={c}
                  className={
                    c === 'concern'
                      ? 'data-[state=on]:border-warning/50 data-[state=on]:bg-warning-wash data-[state=on]:text-warning data-[state=on]:hover:bg-warning-wash'
                      : undefined
                  }
                >
                  {CONCERN_LABELS[c]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ))}
      </div>
      <NumberField
        label="MoCA score, if done"
        unit="of 30"
        className="sm:max-w-xs"
        field={field('mocaScore')}
        value={draft.mocaScore}
        error={errors.mocaScore}
        onChange={(v) => set({ mocaScore: v })}
      />
      <FieldSet>
        <FieldLegend variant="label">Advice and referrals</FieldLegend>
        <div className="grid gap-2 sm:grid-cols-2">
          <CheckCard
            id={`${id}-exercise`}
            label="Exercise advice given"
            checked={draft.exerciseAdvised}
            onChange={(on) => set({ exerciseAdvised: on })}
          />
          {(Object.keys(REFERRAL_LABELS) as Referral[]).map((r) => (
            <CheckCard
              key={r}
              id={`${id}-ref-${r}`}
              label={REFERRAL_LABELS[r]}
              checked={draft.referrals.includes(r)}
              disabled={locked}
              onChange={(on) => toggleReferral(r, on)}
            />
          ))}
        </div>
        {locked && <FieldDescription>Referrals are the doctor&apos;s to make.</FieldDescription>}
      </FieldSet>
    </>
  );
}

function CheckCard({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <FieldLabel htmlFor={id}>
      <Field orientation="horizontal" data-disabled={disabled}>
        <Checkbox
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(c) => onChange(c === true)}
        />
        <FieldContent>
          <FieldTitle className="font-normal">{label}</FieldTitle>
        </FieldContent>
      </Field>
    </FieldLabel>
  );
}

const NEXT_VISIT_IN = [
  { months: 1, label: 'In 1 month' },
  { months: 3, label: 'In 3 months' },
  { months: 6, label: 'In 6 months' },
];

export function PlanStep({ id, draft, errors, set, field, locked }: StepProps) {
  return (
    <>
      <Field data-invalid={Boolean(errors.note)}>
        <FieldLabel htmlFor={`${id}-note`}>Visit note</FieldLabel>
        <Textarea
          {...field('note')}
          rows={6}
          value={draft.note}
          placeholder="What happened, what you found, what they told you."
          onChange={(e) => set({ note: e.target.value })}
        />
        <FieldDescription>
          {draft.note.length} of {NOTE_MAX_LENGTH}. Kept with this visit, and locked when it&apos;s
          signed.
        </FieldDescription>
        <FieldError>{errors.note}</FieldError>
      </Field>
      <Field data-invalid={Boolean(errors.plan)}>
        <FieldLabel htmlFor={`${id}-plan`}>Plan</FieldLabel>
        {locked && <DoctorOnly>The doctor writes the plan.</DoctorOnly>}
        <Textarea
          {...field('plan')}
          rows={4}
          disabled={locked}
          value={draft.plan}
          placeholder="Medicine changes, advice, what to look for at the next visit."
          onChange={(e) => set({ plan: e.target.value })}
        />
        <FieldDescription>
          {draft.plan.length} of {PLAN_MAX_LENGTH}. Medicine changes themselves go in the
          patient&apos;s medicines.
        </FieldDescription>
        <FieldError>{errors.plan}</FieldError>
      </Field>
      <Field data-invalid={Boolean(errors.nextVisitOn)}>
        <FieldLabel htmlFor={`${id}-nextVisitOn`}>Next visit</FieldLabel>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            {...field('nextVisitOn')}
            type="date"
            className="w-auto"
            value={draft.nextVisitOn}
            onChange={(e) => set({ nextVisitOn: e.target.value })}
          />
          {NEXT_VISIT_IN.map(({ months, label }) => (
            <Button
              key={months}
              type="button"
              variant="outline"
              size="sm"
              disabled={!draft.date}
              onClick={() => set({ nextVisitOn: monthsAfter(draft.date, months) })}
            >
              {label}
            </Button>
          ))}
        </div>
        <FieldError>{errors.nextVisitOn}</FieldError>
      </Field>
    </>
  );
}

interface ReviewStepProps {
  patientId: string;
  patientName: string;
  /** Who's looking: the doctor signing, or the nurse handing over. */
  clinicianName: string;
  canSign: boolean;
  visit: VisitInProgress;
  now: Date;
  /** The visit as it would be saved, or the errors stopping it. */
  check: { ok: true; visit: VisitInput } | { ok: false; errors: VisitErrors };
  onGoTo: (step: VisitStepId) => void;
}

export function ReviewStep({
  patientId,
  patientName,
  clinicianName,
  canSign,
  visit,
  now,
  check,
  onGoTo,
}: ReviewStepProps) {
  if (!check.ok) {
    const steps = VISIT_STEPS.filter((s) => s.fields.some((f) => check.errors[f]));
    return (
      <div className="space-y-3">
        <p className="text-sm">{canSign ? 'Fix these before signing:' : 'Still to do:'}</p>
        <ul className="divide-y rounded-lg border">
          {steps.flatMap((step) =>
            step.fields
              .filter((f) => check.errors[f])
              .map((f) => (
                <li key={f} className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <span className="text-sm">
                    <span className="font-medium">{step.title}:</span> {check.errors[f]}
                  </span>
                  <Button type="button" variant="outline" size="sm" onClick={() => onGoTo(step.id)}>
                    Go to {step.title.toLowerCase()}
                  </Button>
                </li>
              )),
          )}
        </ul>
      </div>
    );
  }

  // As it will read once signed.
  const preview: SignedVisit = {
    ...check.visit,
    id: visit.id,
    status: 'signed',
    startedAt: visit.startedAt,
    startedByName: visit.startedByName,
    signedAt: now,
    clinicianName,
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        For {patientName}, seen {formatDate(check.visit.visitedAt, now)}.{' '}
        {canSign
          ? "Signing saves it under your name, with its note, and it doesn't change afterwards."
          : 'Ready for the doctor, who rates the motor exam, writes the plan and signs.'}
      </p>
      <div className="rounded-lg border p-4">
        <VisitDetails patientId={patientId} visit={preview} now={now} />
      </div>
    </div>
  );
}
