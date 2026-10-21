import { TriangleAlertIcon } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { userFacingMessage } from '@/lib/errors';
import { showErrorsAndFocus } from '@/lib/forms';
import { useRecordVisit } from '../api/queries';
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
  type Visit,
} from '../model/visit';
import {
  checkVisit,
  emptyVisit,
  PLAN_MAX_LENGTH,
  type VisitDraft,
  type VisitErrors,
} from '../model/visitForm';

interface RecordVisitFormProps {
  patientId: string;
  patientName: string;
  now: Date;
  onSaved: (visit: Visit) => void;
  onCancel: () => void;
}

/**
 * Record one consultation, grouped the way it runs: when and how, the motor exam,
 * complications, falls and blood pressure, what was asked about, and the plan.
 * Only the time and the ON/OFF state are needed; everything else is optional.
 */
export function RecordVisitForm({
  patientId,
  patientName,
  now,
  onSaved,
  onCancel,
}: RecordVisitFormProps) {
  const id = useId();
  const [draft, setDraft] = useState<VisitDraft>(() => emptyVisit(now));
  const [errors, setErrors] = useState<VisitErrors>({});
  const record = useRecordVisit(patientId);

  const set = (change: Partial<VisitDraft>) => setDraft((d) => ({ ...d, ...change }));
  const f = (name: keyof VisitErrors) => ({
    id: `${id}-${name}`,
    'aria-invalid': Boolean(errors[name]),
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = checkVisit(draft, new Date());
    if (!check.ok) {
      showErrorsAndFocus(event.currentTarget, () => setErrors(check.errors));
      return;
    }
    setErrors({});
    record.mutate(check.visit, { onSuccess: onSaved });
  };

  const lying = numbersOf(draft.lyingSystolic, draft.lyingDiastolic);
  const standing = numbersOf(draft.standingSystolic, draft.standingDiastolic);
  const drop = orthostaticDrop(lying, standing);

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <Section
        title="When and how"
        description="Every score depends on whether they were ON or OFF."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors.date)}>
            <FieldLabel htmlFor={`${id}-date`}>Date</FieldLabel>
            <Input
              {...f('date')}
              type="date"
              value={draft.date}
              onChange={(e) => set({ date: e.target.value })}
            />
            <FieldError>{errors.date}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-time`}>Time of the exam</FieldLabel>
            <Input
              {...f('time')}
              type="time"
              value={draft.time}
              onChange={(e) => set({ time: e.target.value })}
            />
          </Field>
        </div>
        <Choice
          legend="Where"
          name={`${id}-setting`}
          value={draft.setting}
          options={[
            ['clinic', 'In clinic'],
            ['video', 'Video'],
          ]}
          onChange={(v) => set({ setting: v as VisitDraft['setting'] })}
        />
        <Choice
          legend="During the exam"
          name={`${id}-medicationState`}
          value={draft.medicationState}
          options={[
            ['on', 'ON: medicine working'],
            ['off', 'OFF: medicine worn off'],
          ]}
          error={errors.medicationState}
          onChange={(v) => set({ medicationState: v as VisitDraft['medicationState'] })}
        />
        <Field data-invalid={Boolean(errors.lastDoseTime)} className="sm:max-w-xs">
          <FieldLabel htmlFor={`${id}-lastDoseTime`}>Last levodopa dose</FieldLabel>
          <Input
            {...f('lastDoseTime')}
            type="time"
            value={draft.lastDoseTime}
            onChange={(e) => set({ lastDoseTime: e.target.value })}
          />
          <FieldDescription>The same day, before the exam.</FieldDescription>
          <FieldError>{errors.lastDoseTime}</FieldError>
        </Field>
      </Section>

      <Section
        title="Motor exam"
        description="MDS-UPDRS Part III. Video visits can leave out what can't be examined."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField
            label="Part III total"
            hint="0 to 132"
            field={f('updrsPart3Total')}
            value={draft.updrsPart3Total}
            error={errors.updrsPart3Total}
            onChange={(v) => set({ updrsPart3Total: v })}
          />
          <Field>
            <FieldLabel htmlFor={`${id}-hoehnYahr`}>Hoehn and Yahr stage</FieldLabel>
            <NativeSelect
              id={`${id}-hoehnYahr`}
              className="w-full"
              value={draft.hoehnYahr}
              onChange={(e) => set({ hoehnYahr: e.target.value })}
            >
              <NativeSelectOption value="">Not rated</NativeSelectOption>
              {HOEHN_YAHR_STAGES.map((s) => (
                <NativeSelectOption key={s.value} value={String(s.value)}>
                  {s.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>
        <FieldSet>
          <FieldLegend variant="label">Rest tremor, most affected limb (3.17)</FieldLegend>
          <FieldDescription>
            Compared with the watch&apos;s estimate at the same moment.
          </FieldDescription>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Rest tremor rating"
            className="flex-wrap"
            value={draft.restTremorScore}
            onValueChange={(v) => set({ restTremorScore: v })}
          >
            {RATING_WORDS.map((word, score) => (
              <ToggleGroupItem key={word} value={String(score)} className="px-3">
                {score} · {word}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </FieldSet>
        <Field className="sm:max-w-sm">
          <FieldLabel htmlFor={`${id}-dyskinesia`}>Dyskinesia during the exam</FieldLabel>
          <NativeSelect
            id={`${id}-dyskinesia`}
            className="w-full"
            value={draft.dyskinesiaDuringExam}
            onChange={(e) =>
              set({ dyskinesiaDuringExam: e.target.value as VisitDraft['dyskinesiaDuringExam'] })
            }
          >
            <NativeSelectOption value="">Not recorded</NativeSelectOption>
            {Object.entries(DYSKINESIA_LABELS).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </Section>

      <Section
        title="Motor complications"
        description="From MDS-UPDRS Part IV, as the patient and carer describe a usual day."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField
            label="OFF time, hours a day"
            hint="0 to 24"
            decimal
            field={f('offHoursPerDay')}
            value={draft.offHoursPerDay}
            error={errors.offHoursPerDay}
            onChange={(v) => set({ offHoursPerDay: v })}
          />
          <NumberField
            label="Dyskinesia, hours a day"
            hint="0 to 24"
            decimal
            field={f('dyskinesiaHoursPerDay')}
            value={draft.dyskinesiaHoursPerDay}
            error={errors.dyskinesiaHoursPerDay}
            onChange={(v) => set({ dyskinesiaHoursPerDay: v })}
          />
        </div>
      </Section>

      <Section
        title="Falls and blood pressure"
        description="Falls are more common when OFF, and with a drop in blood pressure on standing."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField
            label="Falls since the last visit"
            field={f('fallsSinceLastVisit')}
            value={draft.fallsSinceLastVisit}
            error={errors.fallsSinceLastVisit}
            onChange={(v) => set({ fallsSinceLastVisit: v })}
          />
          <Choice
            legend="Freezing of gait"
            name={`${id}-freezing`}
            value={draft.freezingOfGait}
            options={[
              ['yes', 'Yes'],
              ['no', 'No'],
            ]}
            onChange={(v) => set({ freezingOfGait: v as VisitDraft['freezingOfGait'] })}
          />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <BloodPressureField
            legend="Lying, after 5 minutes"
            idBase={`${id}-bpLying`}
            systolic={draft.lyingSystolic}
            diastolic={draft.lyingDiastolic}
            error={errors.bpLying}
            onChange={(s, d) => set({ lyingSystolic: s, lyingDiastolic: d })}
          />
          <BloodPressureField
            legend="Standing, after 3 minutes"
            idBase={`${id}-bpStanding`}
            systolic={draft.standingSystolic}
            diastolic={draft.standingDiastolic}
            error={errors.bpStanding}
            onChange={(s, d) => set({ standingSystolic: s, standingDiastolic: d })}
          />
        </div>
        {drop && (
          <p
            role="status"
            className={
              drop.orthostatic
                ? 'flex items-start gap-2 rounded-lg bg-warning-wash p-3 text-sm text-warning'
                : 'rounded-lg bg-muted p-3 text-sm text-muted-foreground'
            }
          >
            {drop.orthostatic && (
              <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            )}
            Drops {drop.systolicDrop}/{drop.diastolicDrop} on standing.{' '}
            {drop.orthostatic
              ? `That meets orthostatic hypotension (${ORTHOSTATIC_DROP.systolic} systolic or ${ORTHOSTATIC_DROP.diastolic} diastolic).`
              : 'Not orthostatic hypotension.'}
          </p>
        )}
      </Section>

      <Section
        title="Asked about"
        description="The yearly checks in the AAN Parkinson's quality measures. Concerns show on the patient's page."
      >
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
                  <ToggleGroupItem key={c} value={c}>
                    {CONCERN_LABELS[c]}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          ))}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <NumberField
            label="MoCA score, if done"
            hint="0 to 30"
            field={f('mocaScore')}
            value={draft.mocaScore}
            error={errors.mocaScore}
            onChange={(v) => set({ mocaScore: v })}
          />
          <Field orientation="horizontal" className="items-center self-end">
            <Checkbox
              id={`${id}-exercise`}
              checked={draft.exerciseAdvised}
              onCheckedChange={(checked) => set({ exerciseAdvised: checked === true })}
            />
            <FieldLabel htmlFor={`${id}-exercise`} className="font-normal">
              Exercise advice given
            </FieldLabel>
          </Field>
        </div>
        <FieldSet>
          <FieldLegend variant="label">Referrals</FieldLegend>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            {(Object.keys(REFERRAL_LABELS) as Referral[]).map((r) => (
              <Field key={r} orientation="horizontal" className="w-auto">
                <Checkbox
                  id={`${id}-ref-${r}`}
                  checked={draft.referrals.includes(r)}
                  onCheckedChange={(checked) =>
                    set({
                      referrals:
                        checked === true
                          ? [...draft.referrals, r]
                          : draft.referrals.filter((x) => x !== r),
                    })
                  }
                />
                <FieldLabel htmlFor={`${id}-ref-${r}`} className="font-normal">
                  {REFERRAL_LABELS[r]}
                </FieldLabel>
              </Field>
            ))}
          </div>
        </FieldSet>
      </Section>

      <Section title="Plan">
        <Field data-invalid={Boolean(errors.plan)}>
          <FieldLabel htmlFor={`${id}-plan`}>Plan</FieldLabel>
          <Textarea
            {...f('plan')}
            rows={4}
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
        <Field data-invalid={Boolean(errors.nextVisitOn)} className="sm:max-w-xs">
          <FieldLabel htmlFor={`${id}-nextVisitOn`}>Next visit</FieldLabel>
          <Input
            {...f('nextVisitOn')}
            type="date"
            value={draft.nextVisitOn}
            onChange={(e) => set({ nextVisitOn: e.target.value })}
          />
          <FieldError>{errors.nextVisitOn}</FieldError>
        </Field>
      </Section>

      {record.isError && (
        <ErrorState title="Couldn't save the visit" message={userFacingMessage(record.error)} />
      )}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <p className="text-sm text-muted-foreground">
          Saved under your name for {patientName}. Recorded visits don&apos;t change afterwards.
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={record.isPending}>
            {record.isPending ? 'Saving…' : 'Save visit'}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Both blood pressure numbers as typed, if they're whole numbers. */
function numbersOf(systolic: string, diastolic: string) {
  const s = Number(systolic);
  const d = Number(diastolic);
  if (!/^\d+$/.test(systolic.trim()) || !/^\d+$/.test(diastolic.trim())) return null;
  return { systolic: s, diastolic: d };
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-5 rounded-xl border bg-card p-5">
      <div className="space-y-1">
        <h2 id={headingId} className="text-base font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

interface ChoiceProps {
  legend: string;
  name: string;
  value: string;
  options: [string, string][];
  error?: string;
  onChange: (value: string) => void;
}

function Choice({ legend, name, value, options, error, onChange }: ChoiceProps) {
  return (
    <FieldSet data-invalid={Boolean(error)}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <RadioGroup
        className="flex flex-wrap gap-6"
        value={value}
        aria-invalid={Boolean(error)}
        onValueChange={onChange}
      >
        {options.map(([v, label]) => (
          <Field key={v} orientation="horizontal" className="w-auto">
            <RadioGroupItem id={`${name}-${v}`} value={v} />
            <FieldLabel htmlFor={`${name}-${v}`} className="font-normal">
              {label}
            </FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}

interface NumberFieldProps {
  label: string;
  hint?: string;
  decimal?: boolean;
  field: { id: string; 'aria-invalid': boolean };
  value: string;
  error?: string;
  onChange: (value: string) => void;
}

function NumberField({ label, hint, decimal, field, value, error, onChange }: NumberFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={field.id}>{label}</FieldLabel>
      <Input
        {...field}
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}

interface BloodPressureFieldProps {
  legend: string;
  idBase: string;
  systolic: string;
  diastolic: string;
  error?: string;
  onChange: (systolic: string, diastolic: string) => void;
}

function BloodPressureField({
  legend,
  idBase,
  systolic,
  diastolic,
  error,
  onChange,
}: BloodPressureFieldProps) {
  return (
    <FieldSet data-invalid={Boolean(error)}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <div className="flex items-end gap-2">
        <Field>
          <FieldLabel
            htmlFor={`${idBase}-sys`}
            className="text-xs font-normal text-muted-foreground"
          >
            Systolic
          </FieldLabel>
          <Input
            id={`${idBase}-sys`}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={Boolean(error)}
            value={systolic}
            onChange={(e) => onChange(e.target.value, diastolic)}
          />
        </Field>
        <span aria-hidden="true" className="pb-2 text-muted-foreground">
          /
        </span>
        <Field>
          <FieldLabel
            htmlFor={`${idBase}-dia`}
            className="text-xs font-normal text-muted-foreground"
          >
            Diastolic
          </FieldLabel>
          <Input
            id={`${idBase}-dia`}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={Boolean(error)}
            value={diastolic}
            onChange={(e) => onChange(systolic, e.target.value)}
          />
        </Field>
        <span className="pb-2 text-sm text-muted-foreground">mmHg</span>
      </div>
      <FieldError>{error}</FieldError>
    </FieldSet>
  );
}
