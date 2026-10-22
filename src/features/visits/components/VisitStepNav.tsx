import { CheckIcon, TriangleAlertIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { VISIT_STEPS, type VisitStepId } from '../model/visitSteps';

export type StepState = 'empty' | 'filled' | 'error';

interface VisitStepNavProps {
  current: VisitStepId;
  states: Record<VisitStepId, StepState>;
  summaries: Record<VisitStepId, string | null>;
  onSelect: (step: VisitStepId) => void;
}

/**
 * Every step of the form, to jump between in any order. With room (a container
 * query, as the patient list may be beside it) each shows what's been entered;
 * without, just numbered dots above the step.
 */
export function VisitStepNav({ current, states, summaries, onSelect }: VisitStepNavProps) {
  return (
    <nav aria-label="Visit steps" className="@3xl:sticky @3xl:top-20 @3xl:self-start">
      <ol className="flex gap-1.5 @3xl:flex-col @3xl:gap-0.5">
        {VISIT_STEPS.map((step, index) => {
          const isCurrent = step.id === current;
          const state = states[step.id];
          const summary = summaries[step.id];
          return (
            <li key={step.id} className="flex-1 @3xl:flex-none">
              <button
                type="button"
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelect(step.id)}
                className={cn(
                  'group flex w-full items-start gap-3 rounded-lg p-1.5 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none @3xl:p-2',
                  'hover:bg-muted',
                  isCurrent && '@3xl:bg-primary-wash @3xl:hover:bg-primary-wash',
                )}
              >
                <StepDot number={index + 1} state={state} current={isCurrent} />
                <span className="sr-only min-w-0 @3xl:not-sr-only">
                  <span
                    className={cn(
                      'block text-sm leading-6 font-medium',
                      !isCurrent && 'text-ink-2',
                    )}
                  >
                    {step.title}
                    {step.id === 'visit' && <span className="sr-only">, needed</span>}
                    {state === 'error' && <span className="sr-only">, has something to fix</span>}
                  </span>
                  {summary && (
                    <span
                      className={cn(
                        'block truncate text-xs',
                        state === 'error' ? 'text-destructive' : 'text-muted-foreground',
                      )}
                    >
                      {summary}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function StepDot({
  number,
  state,
  current,
}: {
  number: number;
  state: StepState;
  current: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mx-auto grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums @3xl:mx-0',
        state === 'error' && 'border-destructive bg-destructive-wash text-destructive',
        state === 'filled' && 'border-primary bg-primary text-primary-foreground',
        state === 'empty' && 'bg-card text-muted-foreground',
        current && state !== 'error' && 'ring-3 ring-primary/30',
        current && state === 'empty' && 'border-primary text-primary',
      )}
    >
      {state === 'error' ? (
        <TriangleAlertIcon className="size-3.5" />
      ) : state === 'filled' ? (
        <CheckIcon className="size-3.5" />
      ) : (
        number
      )}
    </span>
  );
}
