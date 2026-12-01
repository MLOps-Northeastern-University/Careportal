import { useMemo } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import { ErrorState } from '@/components/states/ErrorState';
import { Badge } from '@/components/ui/badge';
import { useNow } from '@/hooks/use-now';
import { formatDateTime } from '@/lib/format';
import { useOpsStatus, useReleases } from '../api/queries';
import { releasesChart } from '../charts/opsCharts';
import { HEADLINE_LABELS, HEADLINE_METRICS } from '../model/ops';
import { ChartCard, StatusDot } from './shared';

const ROLLBACK_NOTE =
  'Releases and rollbacks go through the MLModel registry (its active.json), from MLModel’s release workflow; the engine follows it within a minute.';

export function ReleasesTab() {
  const now = useNow();
  const status = useOpsStatus();
  const releases = useReleases();
  const theme = useChartTheme();
  const chart = useMemo(
    () => (releases.data?.releases.length ? releasesChart(releases.data.releases, theme) : null),
    [releases.data, theme],
  );
  const engine = status.data?.engine;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">In service</h2>
              <p className="text-sm text-muted-foreground">
                What the inference engine says it serves.
              </p>
            </div>
            {engine && (
              <span className="flex items-center gap-2 text-sm font-medium">
                <StatusDot tone={engine.ready ? 'ok' : 'bad'} />
                {engine.ready ? 'Serving' : engine.reachable ? 'Serving nothing' : 'Not answering'}
              </span>
            )}
          </div>
          {engine ? (
            <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Model</dt>
              <dd className="font-mono">{engine.modelId ?? '—'}</dd>
              <dt className="text-muted-foreground">Trained as</dt>
              <dd className="font-mono">{engine.candidate ?? '—'}</dd>
              <dt className="text-muted-foreground">Loaded</dt>
              <dd>
                {engine.loadedAt
                  ? `${formatDateTime(engine.loadedAt, now)}, after its self-test`
                  : '—'}
              </dd>
              <dt className="text-muted-foreground">Previous</dt>
              <dd>
                {engine.previousVersion
                  ? `v${engine.previousVersion}, kept loaded for an instant rollback`
                  : 'None kept'}
              </dd>
              <dt className="text-muted-foreground">Last error</dt>
              <dd className={engine.lastError ? 'text-destructive' : ''}>
                {engine.lastError ?? 'None'}
              </dd>
            </dl>
          ) : status.error ? (
            <ErrorState
              title="Couldn't ask the engine"
              error={status.error}
              onRetry={() => void status.refetch()}
            />
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          )}
          <p className="mt-4 border-l-2 pl-3 text-xs text-muted-foreground">{ROLLBACK_NOTE}</p>
        </div>
        <ChartCard
          title="Test results by version"
          description="On the held-out test patients, never used to choose anything."
          chart={chart}
          query={releases}
          what="test results"
          height="h-64"
        />
      </div>
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight">Versions in the registry</h2>
        <p className="text-sm text-muted-foreground">
          {releases.data ? `${releases.data.family}: ` : ''}each with its MLflow run, the patient
          split it was tested on, and its bias check.
        </p>
        {releases.error ? (
          <ErrorState
            title="Couldn't read the registry"
            error={releases.error}
            onRetry={() => void releases.refetch()}
          />
        ) : !releases.data ? (
          <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
        ) : (
          // Focusable, so the table can be scrolled sideways from the keyboard (WCAG 2.1.1).
          <div
            className="mt-3 overflow-x-auto rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            role="region"
            aria-label="Model versions, scrolls sideways"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
          >
            <table className="w-full min-w-[720px] text-left text-sm">
              <caption className="sr-only">Model versions in the registry</caption>
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Version
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Trained as
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    State
                  </th>
                  {HEADLINE_METRICS.map((m) => (
                    <th key={m} scope="col" className="py-2 pr-3 font-semibold">
                      {HEADLINE_LABELS[m]}
                    </th>
                  ))}
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Bias check
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    MLflow run
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    Drift reference
                  </th>
                </tr>
              </thead>
              <tbody>
                {releases.data.releases.map((r) => (
                  <tr key={r.version} className="border-b align-top last:border-0">
                    <th scope="row" className="py-2.5 pr-3 font-mono font-medium">
                      {r.modelId}
                    </th>
                    <td className="py-2.5 pr-3 font-mono">{r.candidate ?? '—'}</td>
                    <td className="py-2.5 pr-3">
                      {r.active ? <Badge>Live</Badge> : <Badge variant="outline">Not live</Badge>}
                    </td>
                    {HEADLINE_METRICS.map((m) => (
                      <td key={m} className="py-2.5 pr-3 tabular-nums">
                        {r.headline[m]?.toFixed(3) ?? '—'}
                      </td>
                    ))}
                    <td className="py-2.5 pr-3">
                      {r.biasPassed === null ? (
                        '—'
                      ) : r.biasPassed ? (
                        'Passed'
                      ) : (
                        <span>
                          <span className="font-medium text-destructive">Failed</span>
                          {r.biasFailed.map((c) => (
                            <span
                              key={`${c.metric}-${c.column}`}
                              className="block text-xs text-muted-foreground"
                            >
                              {c.metric} by {c.column}: gap {c.gap?.toFixed(2) ?? '?'} over{' '}
                              {c.maxGap}
                              {c.worstGroup ? `, worst ${c.worstGroup}` : ''}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">
                      {r.mlflowRunId ? (
                        releases.data.mlflowUrl ? (
                          <a
                            className="text-primary underline-offset-4 hover:underline"
                            href={`${releases.data.mlflowUrl.replace(/\/$/, '')}/#/experiments/1/runs/${r.mlflowRunId}`}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            {r.mlflowRunId.slice(0, 12)}
                          </a>
                        ) : (
                          r.mlflowRunId.slice(0, 12)
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5">
                      {r.driftReference ? (
                        'Yes'
                      ) : (
                        <span className="text-warning">No: drift isn't checked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
