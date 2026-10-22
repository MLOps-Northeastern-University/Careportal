import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CircleAlertIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { ErrorState } from '@/components/states/ErrorState';
import { RingSpinner } from '@/components/states/rings';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { userFacingMessage } from '@/lib/errors';
import { formatClock } from '@/lib/format';
import { showErrorsAndFocus } from '@/lib/forms';
import { useDiscardVisit, useSaveVisit, useSignVisit } from '../api/queries';
import { changesFor, type Visit, type VisitInProgress } from '../model/visit';
import {
  checkVisit,
  draftFromVisit,
  parseVisit,
  type VisitDraft,
  type VisitErrors,
} from '../model/visitForm';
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

// How long after the last change the visit is saved.
const SAVE_AFTER_MS = 600;

interface VisitWorkspaceProps {
  patientId: string;
  patientName: string;
  visit: VisitInProgress;
  /** Who's filling it in. A doctor can do everything; a nurse all but the doctor's part. */
  role: 'nurse' | 'doctor';
  clinicianName: string;
  now: Date;
  onSigned: (visit: Visit) => void;
  /** After saving and closing, or discarding. */
  onLeave: () => void;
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
 * One visit in progress, a step at a time in the order it runs (see VISIT_STEPS).
 * Saved as it's filled in, so an interrupted visit is never lost. Anyone on the
 * care team fills it in; the doctor rates the motor exam, writes the plan and
 * signs, which locks the visit and its note.
 */
export function VisitWorkspace({
  patientId,
  patientName,
  visit,
  role,
  clinicianName,
  now,
  onSigned,
  onLeave,
}: VisitWorkspaceProps) {
  const id = useId();
  const [draft, setDraft] = useState<VisitDraft>(() => draftFromVisit(visit));
  const [errors, setErrors] = useState<VisitErrors>({});
  const [stepId, setStepId] = useState<VisitStepId>('visit');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const save = useSaveVisit(patientId, visit.id);
  const sign = useSignVisit(patientId, visit.id);
  const discard = useDiscardVisit(patientId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Which submit button was used: Next (also what Enter in a box does) or Sign.
  const intent = useRef<'next' | 'sign'>('sign');
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canSign = role === 'doctor';
  const locked = role !== 'doctor';

  const index = VISIT_STEPS.findIndex((s) => s.id === stepId);
  const step = VISIT_STEPS[index] ?? VISIT_STEPS[0]!;
  const isReview = stepId === 'review';

  /** Saves what can be saved now: every field that makes sense, that this person may change. */
  const saveNow = (current: VisitDraft) => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    const { values } = parseVisit(current, new Date());
    save.mutate(changesFor(role, values), { onSuccess: () => setSavedAt(new Date()) });
  };
  const saveSoon = (current: VisitDraft) => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => saveNow(current), SAVE_AFTER_MS);
  };
  // Leaving with a change not yet saved: save it on the way out.
  const latest = useRef(draft);
  const flush = useRef(saveNow);
  useEffect(() => {
    latest.current = draft;
    flush.current = saveNow;
  });
  useEffect(
    () => () => {
      if (pending.current) flush.current(latest.current);
    },
    [],
  );

  const set = (change: Partial<VisitDraft>) => {
    const next = { ...draft, ...change };
    setDraft(next);
    saveSoon(next);
  };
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

  // What the review step shows: the visit as it would be signed, or what stops it.
  const check = isReview ? checkVisit(draft, now) : null;

  /** Next checks this step's fields only, so problems show while it's still open. */
  const next = (form: HTMLFormElement) => {
    const here = errorsOnStep(stepId, parseVisit(draft, new Date()).errors);
    if (!draft.medicationState && stepId === 'visit') {
      here.medicationState = 'Say whether they were ON or OFF during the exam.';
    }
    if (Object.keys(here).length > 0) {
      showErrorsAndFocus(form, () => setErrors(here));
      return;
    }
    setErrors({});
    const following = VISIT_STEPS[index + 1];
    if (following) goTo(following.id);
  };

  const signNow = (form: HTMLFormElement) => {
    const result = checkVisit(draft, new Date());
    if (!result.ok) {
      const errorStep = firstStepWithError(result.errors) ?? stepId;
      showErrorsAndFocus(form, () => {
        setErrors(result.errors);
        setStepId(errorStep);
      });
      return;
    }
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
    setErrors({});
    sign.mutate(result.visit, { onSuccess: onSigned });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const action = intent.current;
    intent.current = 'sign';
    if (action === 'next' || !canSign) next(event.currentTarget);
    else signNow(event.currentTarget);
  };

  const saveAndClose = () => {
    if (pending.current) saveNow(draft);
    onLeave();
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
            <div className="flex flex-wrap items-start justify-between gap-3">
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
              <SaveStatus
                saving={save.isPending}
                failed={save.isError}
                savedAt={savedAt}
                onRetry={() => saveNow(draft)}
              />
            </div>

            {Body ? (
              <Body id={id} draft={draft} errors={errors} set={set} field={field} locked={locked} />
            ) : (
              check && (
                <ReviewStep
                  patientId={patientId}
                  patientName={patientName}
                  clinicianName={clinicianName}
                  canSign={canSign}
                  visit={visit}
                  now={now}
                  check={check}
                  onGoTo={goTo}
                />
              )
            )}
          </section>

          {sign.isError && (
            <ErrorState title="Couldn't sign the visit" message={userFacingMessage(sign.error)} />
          )}

          {/* On a phone the step buttons come first, Save and close and Discard below. */}
          <div className="sticky bottom-0 z-10 flex flex-col-reverse gap-2 rounded-xl border bg-card/95 p-2 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-3">
            <div className="flex justify-between gap-1 sm:justify-start">
              <Button type="button" variant="ghost" onClick={saveAndClose}>
                Save and close
              </Button>
              <DiscardVisit
                pending={discard.isPending}
                onDiscard={() => {
                  if (pending.current) clearTimeout(pending.current);
                  pending.current = null;
                  discard.mutate(visit.id, { onSuccess: onLeave });
                }}
              />
            </div>
            <div className="flex gap-2 max-sm:*:flex-1">
              {previous && (
                <Button type="button" variant="outline" onClick={() => goTo(previous.id)}>
                  <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                  Back
                </Button>
              )}
              {/* First of the submit buttons, so Enter in a box moves on a step rather
                  than signing half a visit. */}
              {following && (
                <Button type="submit" onClick={() => (intent.current = 'next')}>
                  Next<span className="max-sm:sr-only">: {following.title.toLowerCase()}</span>
                  <ArrowRightIcon aria-hidden="true" data-icon="inline-end" />
                </Button>
              )}
              {canSign && (
                <Button
                  type="submit"
                  variant={isReview ? 'default' : 'outline'}
                  disabled={sign.isPending}
                  onClick={() => (intent.current = 'sign')}
                >
                  {sign.isPending ? 'Signing…' : 'Sign visit'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}

/** Whether the visit is saved, as it saves itself. */
function SaveStatus({
  saving,
  failed,
  savedAt,
  onRetry,
}: {
  saving: boolean;
  failed: boolean;
  savedAt: Date | null;
  onRetry: () => void;
}) {
  return (
    <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {saving ? (
        <>
          <RingSpinner size={14} />
          Saving…
        </>
      ) : failed ? (
        <>
          <CircleAlertIcon aria-hidden="true" className="size-3.5 text-destructive" />
          <span className="text-destructive">Not saved.</span>
          <button type="button" className="underline underline-offset-2" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : savedAt ? (
        <>
          <CheckIcon aria-hidden="true" className="size-3.5 text-primary" />
          Saved {formatClock(savedAt)}
        </>
      ) : (
        'Saves as you go'
      )}
    </p>
  );
}

function DiscardVisit({ pending, onDiscard }: { pending: boolean; onDiscard: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" className="text-destructive hover:text-destructive">
          Discard visit
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard this visit?</AlertDialogTitle>
          <AlertDialogDescription>
            Everything entered so far, the note included, is deleted. Use this for a visit started
            by mistake.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={onDiscard}>
            Discard visit
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
