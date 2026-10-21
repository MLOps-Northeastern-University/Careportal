import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { ErrorState } from '@/components/states/ErrorState';
import { Button } from '@/components/ui/button';
import { userFacingMessage } from '@/lib/errors';
import { showErrorsAndFocus } from '@/lib/forms';
import { useRecordVisit } from '../api/queries';
import type { Visit } from '../model/visit';
import { checkVisit, emptyVisit, type VisitDraft, type VisitErrors } from '../model/visitForm';
import {
  errorsOnStep,
  firstStepWithError,
  stepSummary,
  VISIT_STEPS,
  type VisitStepId,
} from '../model/visitSteps';
import {
  ChecksStep,
  DailyStep,
  MotorStep,
  PlanStep,
  PressureStep,
  ReviewStep,
  VisitStep,
  type StepProps,
} from './VisitFormSteps';
import { VisitStepNav, type StepState } from './VisitStepNav';

interface RecordVisitFormProps {
  patientId: string;
  patientName: string;
  /** Who's recording it, for the preview before saving. */
  clinicianName: string;
  now: Date;
  onSaved: (visit: Visit) => void;
  onCancel: () => void;
}

const STEP_BODIES: Record<Exclude<VisitStepId, 'review'>, (props: StepProps) => React.ReactNode> = {
  visit: VisitStep,
  motor: MotorStep,
  daily: DailyStep,
  pressure: PressureStep,
  checks: ChecksStep,
  plan: PlanStep,
};

/**
 * Record one consultation, a step at a time in the order it runs (see VISIT_STEPS).
 * Only the first step is needed. Steps can be visited in any order, and the visit
 * saved from any of them; the last shows it as it will be saved.
 */
export function RecordVisitForm({
  patientId,
  patientName,
  clinicianName,
  now,
  onSaved,
  onCancel,
}: RecordVisitFormProps) {
  const id = useId();
  const [draft, setDraft] = useState<VisitDraft>(() => emptyVisit(now));
  const [errors, setErrors] = useState<VisitErrors>({});
  const [stepId, setStepId] = useState<VisitStepId>('visit');
  const record = useRecordVisit(patientId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Which submit button was used: Next (also what Enter in a box does) or Save.
  const intent = useRef<'next' | 'save'>('save');

  const index = VISIT_STEPS.findIndex((s) => s.id === stepId);
  const step = VISIT_STEPS[index] ?? VISIT_STEPS[0]!;
  const isReview = stepId === 'review';

  const set = (change: Partial<VisitDraft>) => setDraft((d) => ({ ...d, ...change }));
  const field = (name: keyof VisitErrors) => ({
    id: `${id}-${name}`,
    'aria-invalid': Boolean(errors[name]),
  });
  // On a new step, focus moves to its heading, so screen readers say where they are.
  const goTo = (next: VisitStepId) => {
    flushSync(() => setStepId(next));
    headingRef.current?.focus();
  };

  const summaries = useMemo(
    () =>
      Object.fromEntries(VISIT_STEPS.map((s) => [s.id, stepSummary(s.id, draft)])) as Record<
        VisitStepId,
        string | null
      >,
    [draft],
  );
  const states = Object.fromEntries(
    VISIT_STEPS.map((s): [VisitStepId, StepState] => {
      if (Object.keys(errorsOnStep(s.id, errors)).length > 0) return [s.id, 'error'];
      const done = s.id === 'visit' ? draft.medicationState !== '' : summaries[s.id] !== null;
      return [s.id, done ? 'filled' : 'empty'];
    }),
  ) as Record<VisitStepId, StepState>;

  // What the review step shows: the visit as it would be saved, or what stops it.
  const check = isReview ? checkVisit(draft, now) : null;

  /** Next checks this step's fields only, so problems show while it's still open. */
  const next = (form: HTMLFormElement) => {
    const result = checkVisit(draft, new Date());
    const here = result.ok ? {} : errorsOnStep(stepId, result.errors);
    if (Object.keys(here).length > 0) {
      showErrorsAndFocus(form, () => setErrors(here));
      return;
    }
    setErrors({});
    const following = VISIT_STEPS[index + 1];
    if (following) goTo(following.id);
  };

  const save = (form: HTMLFormElement) => {
    const result = checkVisit(draft, new Date());
    if (!result.ok) {
      const errorStep = firstStepWithError(result.errors) ?? stepId;
      showErrorsAndFocus(form, () => {
        setErrors(result.errors);
        setStepId(errorStep);
      });
      return;
    }
    setErrors({});
    record.mutate(result.visit, { onSuccess: onSaved });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const action = intent.current;
    intent.current = 'save';
    if (action === 'next') next(event.currentTarget);
    else save(event.currentTarget);
  };

  const Body = isReview ? null : STEP_BODIES[stepId as Exclude<VisitStepId, 'review'>];
  const following = VISIT_STEPS[index + 1];
  const previous = VISIT_STEPS[index - 1];

  return (
    <form
      noValidate
      aria-label={`Visit for ${patientName}`}
      onSubmit={submit}
      className="@container"
    >
      <div className="grid gap-5 @3xl:grid-cols-[13rem_minmax(0,1fr)] @3xl:gap-8">
        <VisitStepNav current={stepId} states={states} summaries={summaries} onSelect={goTo} />

        <div className="min-w-0 space-y-5">
          <section
            aria-labelledby={`${id}-step`}
            className="space-y-6 rounded-xl border bg-card p-5 sm:p-6"
          >
            <div className="space-y-1">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Step {index + 1} of {VISIT_STEPS.length}
                {stepId === 'visit' ? ' · needed' : isReview ? '' : ' · optional'}
              </p>
              <h2
                id={`${id}-step`}
                ref={headingRef}
                tabIndex={-1}
                className="text-lg font-semibold tracking-tight focus:outline-none"
              >
                {step.title}
              </h2>
              <p className="text-sm text-muted-foreground">{step.description}</p>
            </div>

            {Body ? (
              <Body id={id} draft={draft} errors={errors} set={set} field={field} />
            ) : (
              check && (
                <ReviewStep
                  patientId={patientId}
                  patientName={patientName}
                  clinicianName={clinicianName}
                  now={now}
                  check={check}
                  onGoTo={goTo}
                />
              )
            )}
          </section>

          {record.isError && (
            <ErrorState title="Couldn't save the visit" message={userFacingMessage(record.error)} />
          )}

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
            <div className="flex flex-wrap gap-2">
              {previous && (
                <Button type="button" variant="outline" onClick={() => goTo(previous.id)}>
                  <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                  Back
                </Button>
              )}
              {/* First of the two submit buttons, so Enter in a box moves on a step
                  rather than saving half a visit. */}
              {following && (
                <Button type="submit" onClick={() => (intent.current = 'next')}>
                  Next: {following.title.toLowerCase()}
                  <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
                </Button>
              )}
              <Button
                type="submit"
                variant={isReview ? 'default' : 'outline'}
                disabled={record.isPending}
                onClick={() => (intent.current = 'save')}
              >
                {record.isPending ? 'Saving…' : 'Save visit'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
