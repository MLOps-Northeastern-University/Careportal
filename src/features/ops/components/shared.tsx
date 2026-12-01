import type { ReactNode } from 'react';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { ChartPanel, PanelState } from '@/features/monitoring/components/ChartPanel';
import { cn } from '@/lib/utils';
import type { OpsChart } from '../charts/opsCharts';

/** A card holding one titled chart, its legend and its table view. */
export function ChartCard({
  title,
  description,
  actions,
  chart,
  table,
  query,
  what,
  empty,
  height = 'h-64',
  className,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  chart: OpsChart | null;
  table?: { caption: string; columns: string[]; rows: ReactNode[][] };
  query: { isPending: boolean; error: unknown; refetch: () => unknown };
  what: string;
  /** Said instead of an empty chart, e.g. before the first night has numbers. */
  empty?: string | null;
  height?: string;
  className?: string;
}) {
  return (
    <div className={cn('rounded-xl border bg-card p-4 sm:p-5', className)}>
      <ChartPanel title={title} description={description} actions={actions}>
        {empty ? (
          <p
            className={cn(
              'grid place-items-center rounded-lg border border-dashed text-sm text-muted-foreground',
              height,
            )}
          >
            {empty}
          </p>
        ) : chart ? (
          <>
            <ChartLegend items={chart.legend} />
            <Chart option={chart.option} label={chart.label} className={height} />
            {table && (
              <ChartTable caption={table.caption} columns={table.columns} rows={table.rows} />
            )}
          </>
        ) : (
          <PanelState
            isPending={query.isPending}
            error={query.error}
            onRetry={() => void query.refetch()}
            what={what}
            heightClass={height}
          />
        )}
      </ChartPanel>
    </div>
  );
}

/** A headline number with how it moved. */
export function KpiTile({
  label,
  value,
  note,
  tone = 'flat',
}: {
  label: string;
  value: ReactNode;
  note: ReactNode;
  tone?: 'better' | 'worse' | 'flat';
}) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      <p
        className={cn(
          'mt-0.5 text-xs font-medium',
          tone === 'better' && 'text-primary',
          tone === 'worse' && 'text-destructive',
          tone === 'flat' && 'text-muted-foreground',
        )}
      >
        {note}
      </p>
    </div>
  );
}

const TONES = {
  ok: 'bg-primary',
  warn: 'bg-warning',
  bad: 'bg-destructive',
  off: 'bg-muted-foreground/50',
} as const;

/** A status light, always beside words: the colour is never the only signal. */
export function StatusDot({ tone }: { tone: keyof typeof TONES }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2.5 shrink-0 rounded-full', TONES[tone])}
    />
  );
}
