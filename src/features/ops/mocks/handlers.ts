import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { requireAdmin } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import {
  buildAlerts,
  buildMetricRows,
  buildScoring,
  FAKE_ENGINE,
  FAKE_MODEL_ID,
  FAKE_RELEASES,
} from './fakeOps';

/* The fake Monitoring endpoints (/v1/admin/monitoring/*), as in openapi/backend.json. Admins only. */

let alerts = buildAlerts();
let rows = buildMetricRows();

export function resetOpsData() {
  alerts = buildAlerts();
  rows = buildMetricRows();
}

const base = '/v1/admin/monitoring';

const status = http.get(apiUrl(`${base}/status`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  // As the Backend: each output's latest night, and its nights in a row over the limit.
  const outputs = (['p_off', 'p_dyskinetic', 'p_any_tremor'] as const).map((output) => {
    const metric = `psi_${output}`;
    const nights = rows
      .filter((r) => r.name === metric)
      .sort((a, b) => a.night.localeCompare(b.night));
    const latest = nights.at(-1);
    let over = 0;
    for (const r of [...nights].reverse().slice(0, 3)) {
      if (r.value === null || r.value <= 0.25) break;
      over += 1;
    }
    return {
      output,
      metric,
      checked: true,
      latest_night: latest?.night ?? null,
      latest_psi: latest?.value ?? null,
      nights_over: over,
    };
  });
  const pOff = outputs[0]!;
  const open = alerts.filter((a) => a.state === 'open');
  const scoring = buildScoring(24);
  return HttpResponse.json({
    model_id: FAKE_MODEL_ID,
    engine: { ...FAKE_ENGINE, loaded_at: new Date(Date.now() - 2 * 3_600_000).toISOString() },
    scoring: {
      last_scored_at: new Date(Date.now() - 2 * 60_000).toISOString(),
      hours_last_24h: scoring.reduce((s, h) => s + h.hours_scored, 0),
    },
    drift: {
      checked: true,
      latest_night: pOff.latest_night,
      latest_psi: pOff.latest_psi,
      nights_over: pOff.nights_over,
      nights_needed: 3,
      limit: 0.25,
      outputs,
    },
    alerts: { open: open.length, acknowledged: open.filter((a) => a.acknowledged_at).length },
  } satisfies BackendSchemas['MonitoringStatus']);
});

const metrics = http.get(apiUrl(`${base}/metrics`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  const nights = Number(new URL(request.url).searchParams.get('nights') ?? 30);
  if (!Number.isInteger(nights) || nights < 1 || nights > 180)
    return apiError(422, 'nights: 1 to 180');
  const all = [...new Set(rows.map((r) => r.night))].sort();
  const keep = new Set(all.slice(-nights));
  return HttpResponse.json({
    model_id: FAKE_MODEL_ID,
    nights,
    rows: rows.filter((r) => keep.has(r.night)),
  } satisfies BackendSchemas['MetricsPage']);
});

const scoring = http.get(apiUrl(`${base}/scoring`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  const hours = Number(new URL(request.url).searchParams.get('hours') ?? 48);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) return apiError(422, 'hours: 1 to 168');
  return HttpResponse.json({ hours: buildScoring(hours) } satisfies BackendSchemas['ScoringPage']);
});

const listAlerts = http.get(apiUrl(`${base}/alerts`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  const params = new URL(request.url).searchParams;
  const state = params.get('state');
  const source = params.get('source');
  const shown = alerts
    .filter((a) => (!state || a.state === state) && (!source || a.source === source))
    .sort((a, b) =>
      a.state !== b.state ? (a.state === 'open' ? -1 : 1) : b.opened_at.localeCompare(a.opened_at),
    );
  return HttpResponse.json({
    alerts: shown,
    open: alerts.filter((a) => a.state === 'open').length,
  } satisfies BackendSchemas['AlertList']);
});

const acknowledge = http.post(
  apiUrl(`${base}/alerts/:alertId/acknowledge`),
  async ({ request, params }) => {
    await fakeLatency();
    const admin = requireAdmin(request);
    if (admin instanceof Response) return admin;
    const alert = alerts.find((a) => a.id === params.alertId);
    if (!alert) return apiError(404, 'No such alert.');
    if (!alert.acknowledged_at) {
      alert.acknowledged_by = admin.displayName;
      alert.acknowledged_at = new Date().toISOString();
      // As the Backend: nothing else would close a CI alert, so seeing it does.
      if (alert.source === 'ci' && alert.state === 'open') {
        alert.state = 'closed';
        alert.closed_at = alert.acknowledged_at;
      }
      fakeAudit.record(admin, 'system_alert.acknowledged', { detail: alert.title });
    }
    return HttpResponse.json(alert satisfies BackendSchemas['SystemAlertOut']);
  },
);

const releases = http.get(apiUrl(`${base}/releases`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  return HttpResponse.json(FAKE_RELEASES);
});

const driftReports = http.get(apiUrl(`${base}/drift-reports`), async ({ request }) => {
  await fakeLatency();
  const admin = requireAdmin(request);
  if (admin instanceof Response) return admin;
  return HttpResponse.json({
    reports: [
      {
        name: 'parkinsons-risk-demo-v2-2026-11-12.json',
        location:
          'gs://team17-mlops-neu-training-data/drift/parkinsons-risk-demo-v2-2026-11-12.json',
        written_at: '2026-11-12T02:31:20Z',
      },
    ],
  } satisfies BackendSchemas['DriftReportList']);
});

export const opsHandlers = [
  status,
  metrics,
  scoring,
  listAlerts,
  acknowledge,
  releases,
  driftReports,
];
