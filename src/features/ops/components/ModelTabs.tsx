import { useMemo, useState } from 'react';
import { useChartTheme } from '@/components/charts/theme';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatPercent } from '@/lib/format';
import { useOpsMetrics, useOpsStatus } from '../api/queries';
import {
  agreementChart,
  metricBySliceChart,
  nightLabel,
  psiChart,
  volumeChart,
} from '../charts/opsCharts';
import {
  AGREEMENT_LABELS,
  AGREEMENT_METRICS,
  classMatrixOf,
  confusionOf,
  DRIFT_METRICS,
  lastWeekTotal,
  LOWER_IS_BETTER,
  nightsIn,
  seriesOf,
  SLICES,
  weekChange,
  type AgreementMetric,
  type MetricRow,
  type SliceGroup,
} from '../model/ops';
import { ChartCard, KpiTile } from './shared';
import { OpenAlertsList } from './AlertsTab';
import { ClassMatrixCard } from './ClassMatrixCard';

const NO_NIGHTS =
  'No nights with numbers yet. The nightly job (2 am UTC) compares the scored hours with the patients’ check-ins once there are both.';

function kpi(rows: readonly MetricRow[], name: AgreementMetric) {
  const change = weekChange(seriesOf(rows, name));
  const lower = LOWER_IS_BETTER.has(name);
  const format = (v: number) => (lower ? v.toFixed(3) : formatPercent(v));
  const tone: 'better' | 'worse' | 'flat' =
    change.change === null || Math.abs(change.change) < 0.005
      ? 'flat'
      : change.change > 0 !== lower
        ? 'better'
        : 'worse';
  return {
    value: change.now === null ? '—' : format(change.now),
    note:
      change.change === null
        ? 'Not enough nights to compare'
        : `${change.change >= 0 ? '▲' : '▼'} ${format(Math.abs(change.change))} vs the 7 nights before`,
    tone,
  };
}

export function OverviewTab({ nights }: { nights: number }) {
  const metrics = useOpsMetrics(nights);
  const status = useOpsStatus();
  const theme = useChartTheme();
  const rows = metrics.data;
  const limit = status.data?.drift.limit ?? 0.25;
  const charts = useMemo(
    () =>
      rows && {
        agreement: agreementChart(rows, theme),
        volume: volumeChart(rows, theme),
        psi: psiChart(rows, limit, theme),
      },
    [rows, theme, limit],
  );
  const empty = rows && nightsIn(rows).length === 0 ? NO_NIGHTS : null;
  const hasPsi = rows?.some((r) => DRIFT_METRICS.includes(r.name) && r.value !== null);

  return (
    <div className="space-y-4">
      {rows && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(['accuracy', 'off_recall', 'dyskinetic_recall', 'tremor_recall', 'brier'] as const).map(
            (name) => {
              const k = kpi(rows, name);
              return (
                <KpiTile
                  key={name}
                  label={`${AGREEMENT_LABELS[name]}${LOWER_IS_BETTER.has(name) ? ' (lower is better)' : ''}, last 7 nights`}
                  value={k.value}
                  note={k.note}
                  tone={k.tone}
                />
              );
            },
          )}
          <KpiTile
            label="Check-in pairs, last 7 nights"
            value={lastWeekTotal(seriesOf(rows, 'checkin_pairs'))}
            note="Scored hours with a check-in to compare"
          />
        </div>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Agreement with check-ins"
          description="Each scored hour against the patient's own check-in for it, per night."
          chart={charts?.agreement ?? null}
          query={metrics}
          what="agreement chart"
          empty={empty}
        />
        <ChartCard
          title="Hours scored"
          description="Hours the engine scored per night, and the patients they came from."
          chart={charts?.volume ?? null}
          query={metrics}
          what="hours scored"
          empty={empty}
        />
        <ChartCard
          title="Prediction drift"
          description="P(OFF), P(dyskinesia) and P(any tremor) each night against the training data (PSI). Any of them over the retrain line three nights in a row asks for a retrain."
          chart={charts?.psi ?? null}
          query={metrics}
          what="prediction drift"
          empty={
            empty ??
            (rows && !hasPsi
              ? status.data?.drift.checked === false
                ? 'Drift isn’t checked for this release: its stats.json has no prediction reference. A release trained since 18 Nov has one.'
                : 'No night has had enough hours from 5+ patients yet.'
              : null)
          }
        />
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Open alerts</h2>
          <p className="text-sm text-muted-foreground">
            Newest first. All of them are on the Alerts tab.
          </p>
          <OpenAlertsList />
        </div>
      </div>
    </div>
  );
}

export function ModelTab({ nights }: { nights: number }) {
  const metrics = useOpsMetrics(nights);
  const theme = useChartTheme();
  const [metric, setMetric] = useState<AgreementMetric>('accuracy');
  const [group, setGroup] = useState<SliceGroup>('all');
  const rows = metrics.data;
  const chart = useMemo(
    () => (rows ? metricBySliceChart(rows, metric, group, theme) : null),
    [rows, metric, group, theme],
  );
  const empty = rows && nightsIn(rows).length === 0 ? NO_NIGHTS : null;
  const confusion = rows ? confusionOf(rows) : null;
  const state = rows ? classMatrixOf(rows, 'state_balanced_accuracy') : null;
  const tremor = rows ? classMatrixOf(rows, 'tremor_balanced_accuracy') : null;
  const tableNights = rows ? [...nightsIn(rows)].reverse() : [];

  return (
    <div className="space-y-4">
      <ChartCard
        title="How the model agrees with patients"
        description="Nightly, against the patients' check-ins. A group shows only with 5 or more patients; hover for how many hours each point is from."
        actions={
          <div className="flex flex-wrap gap-2">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Measure"
              className="flex-wrap"
              value={metric}
              onValueChange={(v) => v && setMetric(v as AgreementMetric)}
            >
              {AGREEMENT_METRICS.map((m) => (
                <ToggleGroupItem key={m} value={m}>
                  {AGREEMENT_LABELS[m]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Patients"
              value={group}
              onValueChange={(v) => v && setGroup(v as SliceGroup)}
            >
              <ToggleGroupItem value="all">All</ToggleGroupItem>
              <ToggleGroupItem value="sex">By sex</ToggleGroupItem>
              <ToggleGroupItem value="age">By age</ToggleGroupItem>
              <ToggleGroupItem value="dbs">By DBS</ToggleGroupItem>
            </ToggleGroup>
          </div>
        }
        chart={chart}
        height="h-80"
        query={metrics}
        what="agreement by group"
        empty={empty}
        table={
          rows
            ? {
                caption: `${AGREEMENT_LABELS[metric]} by night`,
                columns: ['Night', ...SLICES[group].map(([, label]) => label)],
                rows: tableNights.map((night) => [
                  nightLabel(night),
                  ...SLICES[group].map(([slice]) => {
                    const v = seriesOf(rows, metric, slice, [night])[0];
                    return v?.value == null
                      ? '—'
                      : metric === 'brier'
                        ? v.value.toFixed(3)
                        : `${formatPercent(v.value)} (${v.count})`;
                  }),
                ]),
              }
            : undefined
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border bg-card p-4 sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">
            OFF against not OFF, last 7 nights
          </h2>
          <p className="text-sm text-muted-foreground">
            Hours with a check-in, at the {confusion?.cutoff ?? 0.5} cut-off on P(OFF).
          </p>
          {confusion ? (
            <table className="mt-4 w-full border-separate border-spacing-2 text-center text-sm">
              <caption className="sr-only">
                Confusion matrix of the model's OFF calls against the check-ins
              </caption>
              <thead>
                <tr>
                  <td>
                    <span className="sr-only">Check-in</span>
                  </td>
                  <th scope="col" className="font-medium text-muted-foreground">
                    Model: not OFF
                  </th>
                  <th scope="col" className="font-medium text-muted-foreground">
                    Model: OFF
                  </th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ['Check-in: OFF', confusion.falseNegative, confusion.truePositive],
                    ['Check-in: not OFF', confusion.trueNegative, confusion.falsePositive],
                  ] as const
                ).map(([label, a, b], row) => (
                  <tr key={label}>
                    <th scope="row" className="text-right font-medium text-muted-foreground">
                      {label}
                    </th>
                    {[a, b].map((n, col) => (
                      <td
                        key={col}
                        className={
                          'rounded-lg py-5 text-lg font-semibold ' +
                          ((row === 0 && col === 1) || (row === 1 && col === 0)
                            ? 'bg-primary/15'
                            : 'bg-muted')
                        }
                      >
                        {n}
                        <span className="block text-xs font-normal text-foreground/80">
                          {(row === 0 && col === 1) || (row === 1 && col === 0)
                            ? 'agree'
                            : 'disagree'}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              No check-in pairs in the last 7 nights.
            </p>
          )}
        </div>
        <ClassMatrixCard
          title="OFF, ON or dyskinetic, last 7 nights"
          description="Hours with a movement answer in the check-in, against the model's likeliest state."
          caption="The model's likeliest state against the check-ins' movement answers"
          data={state}
          empty="No check-ins with a movement answer in the last 7 nights."
        />
        <ClassMatrixCard
          title="Tremor, last 7 nights"
          description="Hours with a tremor answer in the check-in, against the model's likeliest tremor level."
          caption="The model's likeliest tremor level against the check-ins' tremor answers"
          data={tremor}
          empty="No check-ins with a tremor answer in the last 7 nights."
        />
        <div className="rounded-xl border bg-card p-4 text-sm sm:p-5">
          <h2 className="text-lg font-semibold tracking-tight">Reading these numbers</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-muted-foreground">
            <li>
              Check-ins are the only labels after release. They're sparse (about one hour in six)
              and self-reported, so a night with few pairs moves a lot.
            </li>
            <li>
              OFF recall: of the hours a patient said OFF, the share the model called OFF. OFF
              precision: of the model's OFF calls, the share the patient agreed with.
            </li>
            <li>
              Dyskinesia and tremor recall: of the hours a patient said dyskinetic, or said they had
              any tremor, the share the model said so too. Balanced accuracy compares the model's
              likeliest answer with the check-in's, with each answer counting the same, so a model
              that always says the common answer scores no better than chance.
            </li>
            <li>
              The Brier score looks at how sure the model was, not just which side of the cut-off.
              Lower is better.
            </li>
            <li>
              A gap between groups that lasts is worth a look; a release is also checked for gaps by
              sex, age, DBS and disease stage before it goes out (Releases tab).
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
