import { backend, unwrap } from '@/api/client';
import type { BackendSchemas } from '@/api/schemas';
import type {
  AlertSource,
  DriftReport,
  MetricRow,
  OpsStatus,
  ReleaseList,
  ScoringHour,
  SystemAlert,
} from '../model/ops';

/*
 * The Monitoring page's endpoints (/v1/admin/monitoring/*, openapi/backend.json). The only code
 * that knows these paths and shapes.
 */

const toDate = (iso: string) => new Date(iso);
const maybeDate = (iso: string | null | undefined) => (iso ? new Date(iso) : null);

export async function getStatus(signal?: AbortSignal): Promise<OpsStatus> {
  const s = await unwrap(backend.GET('/v1/admin/monitoring/status', { signal }));
  return {
    modelId: s.model_id,
    engine: {
      reachable: s.engine.reachable,
      ready: s.engine.ready ?? false,
      modelId: s.engine.model_id ?? null,
      version: s.engine.version ?? null,
      candidate: s.engine.candidate ?? null,
      labels: s.engine.labels ?? [],
      loadedAt: maybeDate(s.engine.loaded_at),
      previousVersion: s.engine.previous_version ?? null,
      lastError: s.engine.last_error ?? null,
    },
    scoring: {
      lastScoredAt: maybeDate(s.scoring.last_scored_at),
      hoursLast24h: s.scoring.hours_last_24h,
    },
    drift: {
      checked: s.drift.checked,
      latestNight: s.drift.latest_night,
      latestPsi: s.drift.latest_psi,
      nightsOver: s.drift.nights_over,
      nightsNeeded: s.drift.nights_needed,
      limit: s.drift.limit,
      outputs: (s.drift.outputs ?? []).map((o) => ({
        output: o.output,
        metric: o.metric,
        checked: o.checked,
        latestNight: o.latest_night,
        latestPsi: o.latest_psi,
        nightsOver: o.nights_over,
      })),
    },
    alerts: { open: s.alerts.open, acknowledged: s.alerts.acknowledged },
  };
}

export async function getMetrics(nights: number, signal?: AbortSignal): Promise<MetricRow[]> {
  const data = await unwrap(
    backend.GET('/v1/admin/monitoring/metrics', { params: { query: { nights } }, signal }),
  );
  return data.rows.map((r) => ({
    night: r.night,
    modelId: r.model_id,
    name: r.name,
    slice: r.slice,
    value: r.value,
    count: r.count,
    details: (r.details as Record<string, unknown> | null | undefined) ?? null,
  }));
}

export async function getScoring(hours: number, signal?: AbortSignal): Promise<ScoringHour[]> {
  const data = await unwrap(
    backend.GET('/v1/admin/monitoring/scoring', { params: { query: { hours } }, signal }),
  );
  return data.hours.map((h) => ({ hour: toDate(h.hour), hoursScored: h.hours_scored }));
}

function toAlert(a: BackendSchemas['SystemAlertOut']): SystemAlert {
  return {
    id: a.id,
    source: a.source,
    title: a.title,
    detail: a.detail,
    severity: a.severity,
    state: a.state,
    openedAt: toDate(a.opened_at),
    closedAt: maybeDate(a.closed_at),
    url: a.url,
    acknowledgedBy: a.acknowledged_by,
    acknowledgedAt: maybeDate(a.acknowledged_at),
  };
}

export async function listAlerts(
  filter: { state?: 'open' | 'closed'; source?: AlertSource },
  signal?: AbortSignal,
): Promise<{ alerts: SystemAlert[]; open: number }> {
  const data = await unwrap(
    backend.GET('/v1/admin/monitoring/alerts', {
      params: { query: { state: filter.state, source: filter.source, limit: 200 } },
      signal,
    }),
  );
  return { alerts: data.alerts.map(toAlert), open: data.open };
}

export async function acknowledgeAlert(id: string): Promise<SystemAlert> {
  const data = await unwrap(
    backend.POST('/v1/admin/monitoring/alerts/{alert_id}/acknowledge', {
      params: { path: { alert_id: id } },
    }),
  );
  return toAlert(data);
}

export async function listReleases(signal?: AbortSignal): Promise<ReleaseList> {
  const data = await unwrap(backend.GET('/v1/admin/monitoring/releases', { signal }));
  return {
    family: data.family,
    activeVersion: data.active_version,
    mlflowUrl: data.mlflow_url,
    releases: data.releases.map((r) => ({
      version: r.version,
      modelId: r.model_id,
      candidate: r.candidate,
      active: r.active,
      mlflowRunId: r.mlflow_run_id,
      splitHash: r.split_hash,
      driftReference: r.drift_reference,
      testHours: r.test_hours,
      headline: r.headline,
      biasPassed: r.bias_passed,
      biasFailed: r.bias_failed.map((c) => ({
        label: c.label,
        metric: c.metric,
        column: c.column,
        gap: c.gap,
        maxGap: c.max_gap,
        worstGroup: c.worst_group,
      })),
    })),
  };
}

export async function listDriftReports(signal?: AbortSignal): Promise<DriftReport[]> {
  const data = await unwrap(backend.GET('/v1/admin/monitoring/drift-reports', { signal }));
  return data.reports.map((r) => ({
    name: r.name,
    location: r.location,
    writtenAt: maybeDate(r.written_at),
  }));
}
