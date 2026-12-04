import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/states/ErrorState';
import { formatTimeAgo } from '@/lib/format';
import { useOpsStatus } from '../api/queries';
import { driftSummary, worstDriftOutput } from '../model/ops';
import { StatusDot } from './shared';

/** The five lights at the top of the page: engine, scoring, drift, alerts and the model in use. */
export function StatusStrip({ now }: { now: Date }) {
  const { data, error, isPending, refetch } = useOpsStatus();
  if (isPending) {
    return (
      <div
        role="status"
        aria-label="Loading the service status"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[92px] rounded-xl" />
        ))}
      </div>
    );
  }
  if (error || !data) {
    return (
      <ErrorState
        title="Couldn't load the service status"
        error={error}
        onRetry={() => void refetch()}
      />
    );
  }
  const { engine, scoring, drift, alerts } = data;
  const engineTone = !engine.reachable ? 'bad' : engine.ready ? 'ok' : 'bad';
  const engineText = !engine.reachable
    ? 'Not answering'
    : engine.ready
      ? `Serving v${engine.version}`
      : 'Serving nothing';
  const scored = scoring.lastScoredAt;
  const stale = !scored || now.getTime() - scored.getTime() > 2 * 3_600_000;
  const d = driftSummary(drift);
  const worst = worstDriftOutput(drift);

  const tiles = [
    {
      label: 'Inference engine',
      tone: engineTone,
      text: engineText,
      sub: engine.ready ? (engine.modelId ?? '') : (engine.lastError ?? 'No model loaded'),
      mono: engine.ready,
    },
    {
      label: 'Scoring',
      tone: stale ? 'warn' : 'ok',
      text: scored ? `Scored ${formatTimeAgo(scored, now)}` : 'Nothing scored yet',
      sub: `${scoring.hoursLast24h} patient-hours in the last 24 h`,
    },
    {
      label: 'Drift',
      tone: d.tone,
      text: d.text,
      sub: drift.checked
        ? worst?.latestPsi == null
          ? 'Waiting for a night with enough hours'
          : `${worst.metric} ${worst.latestPsi.toFixed(3)} · retrain over ${drift.limit} for ${drift.nightsNeeded} nights`
        : 'This release has no prediction reference',
    },
    {
      label: 'Alerts',
      tone: alerts.open ? 'bad' : 'ok',
      text: alerts.open ? `${alerts.open} open` : 'None open',
      sub: alerts.open ? `${alerts.acknowledged} acknowledged` : 'Services, CI and drift',
    },
  ] as const;

  return (
    <ul aria-label="Service status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.label} className="rounded-xl border bg-card p-4">
          <p className="text-xs font-semibold text-muted-foreground">{t.label}</p>
          <p className="mt-1 flex items-center gap-2 text-base font-semibold">
            <StatusDot tone={t.tone} />
            {t.text}
          </p>
          <p
            className={
              'mt-0.5 truncate text-xs text-muted-foreground' +
              ('mono' in t && t.mono ? ' font-mono' : '')
            }
            title={t.sub}
          >
            {t.sub}
          </p>
        </li>
      ))}
    </ul>
  );
}
