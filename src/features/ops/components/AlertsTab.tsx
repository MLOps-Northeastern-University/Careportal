import { ExternalLinkIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import { ErrorState } from '@/components/states/ErrorState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useNow } from '@/hooks/use-now';
import { formatDateTime, formatTimeAgo } from '@/lib/format';
import { useAcknowledgeAlert, useSystemAlerts } from '../api/queries';
import { alertsPerDayChart } from '../charts/opsCharts';
import { SOURCE_LABELS, type AlertSource, type SystemAlert } from '../model/ops';
import { ChartCard } from './shared';

function duration(from: Date, to: Date): string {
  const minutes = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

function StateBadge({ alert }: { alert: SystemAlert }) {
  if (alert.state === 'closed') return <Badge variant="outline">Closed</Badge>;
  if (alert.acknowledgedAt)
    return (
      <Badge variant="outline" className="border-warning/40 bg-warning-wash text-warning">
        Acknowledged
      </Badge>
    );
  return <Badge variant="destructive">Open</Badge>;
}

function AlertRow({
  alert,
  now,
  compact = false,
}: {
  alert: SystemAlert;
  now: Date;
  compact?: boolean;
}) {
  const acknowledge = useAcknowledgeAlert();
  const ended = alert.closedAt ?? now;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
      <div className="w-28 shrink-0 pt-0.5">
        <StateBadge alert={alert} />
      </div>
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-medium">{alert.title}</p>
        {alert.detail && <p className="text-sm text-muted-foreground">{alert.detail}</p>}
        <p className="mt-1 text-xs text-muted-foreground">
          {SOURCE_LABELS[alert.source]} · opened {formatDateTime(alert.openedAt, now)}
          {alert.state === 'closed'
            ? ` · lasted ${duration(alert.openedAt, ended)}`
            : ` · open ${formatTimeAgo(alert.openedAt, now).replace(' ago', '')}`}
          {alert.acknowledgedBy && ` · acknowledged by ${alert.acknowledgedBy}`}
        </p>
      </div>
      {!compact && (
        <div className="flex shrink-0 gap-2">
          {alert.state === 'open' && !alert.acknowledgedAt && (
            <Button
              size="sm"
              variant="outline"
              disabled={acknowledge.isPending}
              onClick={() => acknowledge.mutate(alert.id)}
              aria-label={`Acknowledge: ${alert.title}`}
            >
              Acknowledge
            </Button>
          )}
          {alert.url && /^https:\/\//.test(alert.url) && (
            <Button size="sm" variant="ghost" asChild>
              <a
                href={alert.url}
                target="_blank"
                rel="noreferrer noopener"
                aria-label={`Open ${alert.source === 'ci' ? 'the run' : 'the logs'} for: ${alert.title} (new tab)`}
              >
                {alert.source === 'ci' ? 'Run' : 'Logs'}
                <ExternalLinkIcon aria-hidden="true" />
              </a>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** The open alerts, for the Overview tab. */
export function OpenAlertsList() {
  const now = useNow();
  const { data, error, isPending, refetch } = useSystemAlerts({ state: 'open' });
  if (isPending) return <p className="mt-3 text-sm text-muted-foreground">Loading…</p>;
  if (error || !data)
    return (
      <ErrorState title="Couldn't load the alerts" error={error} onRetry={() => void refetch()} />
    );
  if (!data.alerts.length)
    return <p className="mt-3 text-sm text-muted-foreground">Nothing open. All quiet.</p>;
  return (
    <ul className="mt-2 divide-y">
      {data.alerts.slice(0, 5).map((a) => (
        <AlertRow key={a.id} alert={a} now={now} compact />
      ))}
    </ul>
  );
}

type Filter = 'all' | 'open' | AlertSource;

export function AlertsTab() {
  const now = useNow();
  const theme = useChartTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const all = useSystemAlerts();
  const shown = useMemo(
    () =>
      (all.data?.alerts ?? []).filter((a) =>
        filter === 'all' ? true : filter === 'open' ? a.state === 'open' : a.source === filter,
      ),
    [all.data, filter],
  );
  const chart = useMemo(
    () => (all.data ? alertsPerDayChart(all.data.alerts, 30, theme, now) : null),
    [all.data, theme, now],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">System alerts</h2>
            <p className="text-sm text-muted-foreground">
              Cloud Monitoring incidents, CI and pipeline alerts, and drift, in one place. The
              emails still go out as now.
            </p>
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Show"
            value={filter}
            onValueChange={(v) => v && setFilter(v as Filter)}
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="open">Open</ToggleGroupItem>
            <ToggleGroupItem value="monitoring">Services</ToggleGroupItem>
            <ToggleGroupItem value="ci">CI</ToggleGroupItem>
            <ToggleGroupItem value="drift">Drift</ToggleGroupItem>
          </ToggleGroup>
        </div>
        {all.error ? (
          <ErrorState
            title="Couldn't load the alerts"
            error={all.error}
            onRetry={() => void all.refetch()}
          />
        ) : all.isPending ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        ) : shown.length ? (
          <ul aria-label="System alerts" className="mt-2 divide-y">
            {shown.map((a) => (
              <AlertRow key={a.id} alert={a} now={now} />
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No alerts here.</p>
        )}
      </div>
      <ChartCard
        title="Alerts per day"
        description="Opened each day, by source, for the last 30 days."
        chart={chart}
        query={all}
        what="alerts per day"
        height="h-56"
      />
    </div>
  );
}
