import { useMemo } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import { formatDate, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useDriftReports, useOpsMetrics, useOpsScoring, useOpsStatus } from '../api/queries';
import {
  delayChart,
  featureShiftChart,
  hourLabel,
  nightLabel,
  psiChart,
  scoringChart,
  wearChart,
} from '../charts/opsCharts';
import {
  DRIFT_METRICS,
  DRIFT_OUTPUTS,
  driftOutputLabel,
  nightsIn,
  patientsPerNight,
  seriesOf,
  weekChange,
  worstDriftOutput,
} from '../model/ops';
import { ChartCard, KpiTile } from './shared';

export function DriftTab({ nights }: { nights: number }) {
  const metrics = useOpsMetrics(nights);
  const status = useOpsStatus();
  const reports = useDriftReports();
  const theme = useChartTheme();
  const rows = metrics.data;
  const drift = status.data?.drift;
  const limit = drift?.limit ?? 0.25;
  const charts = useMemo(
    () => rows && { psi: psiChart(rows, limit, theme), features: featureShiftChart(rows, theme) },
    [rows, limit, theme],
  );
  // The badges follow the output closest to the rule (P(OFF) until the status says otherwise).
  const closest = (drift && worstDriftOutput(drift)?.metric) ?? 'psi_p_off';
  const last = rows ? seriesOf(rows, closest).slice(-(drift?.nightsNeeded ?? 3)) : [];
  const hasPsi = last.some((v) => v.value !== null);
  const hasShift = rows?.some((r) => r.name.startsWith('shift_') && r.value !== null);

  return (
    <div className="space-y-4">
      <section
        aria-label="Retraining rule"
        className="flex flex-wrap items-center gap-4 rounded-xl border border-warning/30 bg-warning-wash p-4 text-sm"
      >
        <div className="min-w-0 flex-1 basis-80">
          <p className="font-semibold text-warning">Retraining rule</p>
          <p className="mt-1 text-muted-foreground">
            Any of P(OFF), P(dyskinesia) or P(any tremor) over {limit} for{' '}
            {drift?.nightsNeeded ?? 3} nights in a row, each with 5+ patients, writes a drift
            report. MLModel's Drift workflow opens a GitHub issue; the retrain starts 24 h later
            unless someone closes it.
          </p>
        </div>
        {drift?.checked === false ? (
          <p className="font-medium">Not checked for this release (no prediction reference).</p>
        ) : hasPsi ? (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">
              {driftOutputLabel(closest)}, the closest to the rule
            </p>
            <ol aria-label="The last nights" className="flex gap-1.5">
              {last.map((v) => {
                const over = v.value !== null && v.value > limit;
                return (
                  <li
                    key={v.night}
                    className={cn(
                      'grid h-10 w-14 place-items-center rounded-lg text-xs font-semibold',
                      v.value === null
                        ? 'bg-muted text-muted-foreground'
                        : over
                          ? 'bg-destructive text-background'
                          : 'bg-primary text-primary-foreground',
                    )}
                  >
                    <span>{nightLabel(v.night)}</span>
                    <span className="font-normal">
                      {v.value === null ? 'no data' : over ? 'over' : 'under'}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <p className="font-medium">No night with enough hours yet.</p>
        )}
      </section>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Prediction drift"
          description={`P(OFF), P(dyskinesia) and P(any tremor) per night, with the watch (0.1) and retrain (${limit}) lines.`}
          chart={charts?.psi ?? null}
          query={metrics}
          what="prediction drift"
          empty={
            rows && !rows.some((r) => DRIFT_METRICS.includes(r.name) && r.value !== null)
              ? 'No prediction drift numbers yet.'
              : null
          }
          table={
            rows
              ? {
                  caption: 'Prediction drift (PSI) by night',
                  columns: ['Night', ...DRIFT_OUTPUTS.map(([, , label]) => label)],
                  rows: [...nightsIn(rows)]
                    .reverse()
                    .map((night) => [
                      nightLabel(night),
                      ...DRIFT_OUTPUTS.map(
                        ([, metric]) =>
                          seriesOf(rows, metric, 'all', [night])[0]?.value?.toFixed(3) ?? '—',
                      ),
                    ]),
                }
              : undefined
          }
        />
        <ChartCard
          title="Input drift"
          description="How many training standard deviations each wrist feature's mean has moved. Shown, never acted on: a hint the watch data changed."
          chart={charts?.features ?? null}
          query={metrics}
          what="input drift"
          empty={rows && !hasShift ? 'No wrist-feature shifts yet.' : null}
        />
      </div>
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold tracking-tight">Drift reports</h2>
        <p className="text-sm text-muted-foreground">
          What the nightly check wrote when the rule held. Each became a GitHub issue.
        </p>
        {reports.data?.length ? (
          <ul className="mt-3 divide-y text-sm">
            {reports.data.map((r) => (
              <li key={r.location} className="flex flex-wrap justify-between gap-2 py-2.5">
                <span className="font-mono">{r.name}</span>
                <span className="text-muted-foreground">
                  {r.writtenAt ? formatDate(r.writtenAt) : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            {reports.isPending
              ? 'Loading…'
              : 'None yet: no model has drifted enough to ask for a retrain.'}
          </p>
        )}
      </div>
    </div>
  );
}

export function DataTab({ nights }: { nights: number }) {
  const metrics = useOpsMetrics(nights);
  const scoring = useOpsScoring(48);
  const theme = useChartTheme();
  const rows = metrics.data;
  const charts = useMemo(
    () => rows && { wear: wearChart(rows, theme), delay: delayChart(rows, theme) },
    [rows, theme],
  );
  const scoringChartData = useMemo(
    () => (scoring.data ? scoringChart(scoring.data, theme) : null),
    [scoring.data, theme],
  );
  const empty = rows && nightsIn(rows).length === 0 ? 'No nights with watch data yet.' : null;
  const mean = (name: string) => weekChange(seriesOf(rows ?? [], name)).now;
  const patients = rows
    ? patientsPerNight(rows)
        .filter((v) => v.value !== null)
        .at(-1)?.value
    : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile
          label="Patients scored"
          value={patients ?? '—'}
          note="On the last night with scores"
        />
        <KpiTile
          label="Waking hours worn"
          value={mean('worn_hour_share') === null ? '—' : formatPercent(mean('worn_hour_share')!)}
          note="Mean of the last 7 nights"
        />
        <KpiTile
          label="Worn hours usable"
          value={
            mean('usable_hour_share') === null ? '—' : formatPercent(mean('usable_hour_share')!)
          }
          note="Mean of the last 7 nights"
        />
        <KpiTile
          label="Chunk delay, 95th percentile"
          value={
            mean('chunk_delay_minutes_p95') === null
              ? '—'
              : `${mean('chunk_delay_minutes_p95')!.toFixed(0)} min`
          }
          note="Recording to arriving, last 7 nights"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Watch wear"
          description="Share of waking hours worn, and of those, usable for scoring."
          chart={charts?.wear ?? null}
          query={metrics}
          what="watch wear"
          empty={empty}
        />
        <ChartCard
          title="Chunk delay"
          description="95th percentile minutes from recording to arriving at the Backend."
          chart={charts?.delay ?? null}
          query={metrics}
          what="chunk delay"
          empty={empty}
        />
        <ChartCard
          className="xl:col-span-2"
          title="Scoring, the last 48 hours"
          description="Patient-hours the engine scored in each hour (UTC). A gap with watches being worn means scoring stopped; the Alerts tab says why."
          chart={scoringChartData}
          query={scoring}
          what="scoring"
          table={
            scoring.data
              ? {
                  caption: 'Patient-hours scored per hour',
                  columns: ['Hour (UTC)', 'Patient-hours'],
                  rows: [...scoring.data]
                    .reverse()
                    .map((h) => [`${formatDate(h.hour)} ${hourLabel(h.hour)}`, h.hoursScored]),
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
