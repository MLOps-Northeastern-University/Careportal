import { CircleCheckIcon, CircleXIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { EmptyState } from '@/components/states/EmptyState';
import { ErrorState } from '@/components/states/ErrorState';
import { LoadingState } from '@/components/states/LoadingState';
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { userFacingMessage } from '@/lib/errors';
import { formatPercent, formatRate, formatTimeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useModels, useRollbackModel, useRolloutModel } from '../api/queries';
import {
  DRIFT_LABELS,
  HEALTH_LABELS,
  nextRolloutStep,
  ROLLOUT_STEPS,
  rolloutCandidates,
  type ModelHealth,
  type ModelStatus,
} from '../model/admin';

/** Health shown with an icon and a word, never colour alone. */
const HEALTH_LOOK: Record<ModelHealth, { icon: LucideIcon; className: string }> = {
  healthy: { icon: CircleCheckIcon, className: 'text-primary' },
  degraded: { icon: TriangleAlertIcon, className: 'text-warning' },
  failing: { icon: CircleXIcon, className: 'text-destructive' },
};

/** Each model the Backend serves, its health, and controls to roll versions out or back. */
export function ModelCards({ now }: { now: Date }) {
  const { data: models, error, isPending, refetch } = useModels();

  if (isPending) return <LoadingState label="Loading models…" />;
  if (!models) {
    return (
      <ErrorState
        title="Couldn't load models"
        message={userFacingMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }
  if (models.length === 0) return <EmptyState nothingYet title="No models yet" />;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {models.map((model) => (
        <ModelCard key={model.id} model={model} now={now} />
      ))}
    </div>
  );
}

function ModelCard({ model, now }: { model: ModelStatus; now: Date }) {
  const headingId = useId();
  const health = HEALTH_LOOK[model.health];
  const HealthIcon = health.icon;
  const rollout = useRolloutModel();
  const rollback = useRollbackModel();
  const candidates = rolloutCandidates(model);
  const [picked, setPicked] = useState(candidates[0] ?? '');
  // After a rollout or rollback the choices change; fall back to the first one still offered.
  const version = candidates.includes(picked) ? picked : (candidates[0] ?? '');
  const failure = rollout.error ?? rollback.error;
  const busy = rollout.isPending || rollback.isPending;

  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl border p-5">
      {/* The status stays top right, however long the description. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            {model.name}
          </h2>
          <p className="text-sm text-muted-foreground">{model.purpose}</p>
        </div>
        <p className={cn('flex items-center gap-1.5 text-sm font-medium', health.className)}>
          <HealthIcon aria-hidden="true" className="size-4" />
          {HEALTH_LABELS[model.health]}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <div>
          <dt className="text-muted-foreground">Live version</dt>
          <dd className="font-mono">{model.liveVersion}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Errors, last 24 h</dt>
          <dd>{formatRate(model.errorRate)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground">Drift</dt>
          <dd>{DRIFT_LABELS[model.drift]}</dd>
        </div>
      </dl>

      {model.rollout ? (
        <div className="space-y-3 rounded-lg bg-muted/50 p-3 text-sm">
          <p>
            Rolling out <span className="font-mono">{model.rollout.version}</span> to{' '}
            <strong>{formatPercent(model.rollout.trafficShare)}</strong> of predictions, since{' '}
            {formatTimeAgo(model.rollout.startedAt, now)}.
            {model.rollout.errorRate !== null &&
              ` Errors so far: ${formatRate(model.rollout.errorRate)}.`}
          </p>
          <div
            role="progressbar"
            aria-label={`Share of predictions on ${model.rollout.version}`}
            aria-valuenow={Math.round(model.rollout.trafficShare * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-primary/15"
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${model.rollout.trafficShare * 100}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                rollout.mutate({
                  modelId: model.id,
                  version: model.rollout?.version ?? '',
                  share: nextRolloutStep(model.rollout?.trafficShare ?? 0),
                })
              }
            >
              {nextRolloutStep(model.rollout.trafficShare) >= 1
                ? 'Make it live'
                : `Widen to ${formatPercent(nextRolloutStep(model.rollout.trafficShare))}`}
            </Button>
            <ConfirmRollback
              label="Stop rollout"
              title={`Stop rolling out ${model.rollout.version}?`}
              description={`All predictions go back to ${model.liveVersion}.`}
              disabled={busy}
              onConfirm={() => rollback.mutate(model.id)}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          {candidates.length > 0 && (
            <>
              <NativeSelect
                size="sm"
                aria-label={`Version of ${model.name} to roll out`}
                value={version}
                onChange={(event) => setPicked(event.target.value)}
              >
                {candidates.map((candidate) => (
                  <NativeSelectOption key={candidate} value={candidate}>
                    {candidate}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Button
                size="sm"
                disabled={busy || !version}
                onClick={() =>
                  rollout.mutate({ modelId: model.id, version, share: ROLLOUT_STEPS[0] })
                }
              >
                Start rollout at {formatPercent(ROLLOUT_STEPS[0])}
              </Button>
            </>
          )}
          {model.previousVersion && (
            <ConfirmRollback
              label={`Roll back to ${model.previousVersion}`}
              title={`Roll ${model.name} back to ${model.previousVersion}?`}
              description={`All predictions switch from ${model.liveVersion} to ${model.previousVersion} straight away.`}
              disabled={busy}
              onConfirm={() => rollback.mutate(model.id)}
            />
          )}
          {candidates.length === 0 && !model.previousVersion && (
            <p className="text-sm text-muted-foreground">No newer version registered.</p>
          )}
        </div>
      )}

      {failure && (
        <ErrorState title="That didn't go through" message={userFacingMessage(failure)} />
      )}
      <p className="text-xs text-muted-foreground">
        Checked {formatTimeAgo(model.evaluatedAt, now)}
      </p>
    </section>
  );
}

interface ConfirmRollbackProps {
  label: string;
  title: string;
  description: string;
  disabled: boolean;
  onConfirm: () => void;
}

function ConfirmRollback({ label, title, description, disabled, onConfirm }: ConfirmRollbackProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={disabled}>
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
