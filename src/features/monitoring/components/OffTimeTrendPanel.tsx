import { useMemo } from 'react';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { useChartTheme } from '@/components/charts/theme';
import { formatHours, formatPercent } from '@/lib/format';
import { useMonitoringTrend } from '../api/queries';
import { offTimeTrendChart } from '../charts/offTimeTrend';
import { formatDay } from '../model/days';
import { ChartPanel, PanelState } from './ChartPanel';

/** Hours OFF each day of monitoring, against the first week. */
export function OffTimeTrendPanel({ patientId }: { patientId: string }) {
  const { data, error, isPending, refetch } = useMonitoringTrend(patientId);
  const theme = useChartTheme();
  const chart = useMemo(() => (data ? offTimeTrendChart(data, theme) : null), [data, theme]);

  return (
    <ChartPanel
      title="OFF time trend"
      description="Hours a day above the OFF threshold, in waking hours."
    >
      {chart && data ? (
        <>
          <ChartLegend items={chart.legend} />
          <Chart option={chart.option} label={chart.label} className="h-64" />
          <ChartTable
            caption="OFF time, dyskinesia and wear time by day"
            columns={['Day', 'OFF time', 'Dyskinesia', 'Watch worn']}
            rows={[...data.days]
              .reverse()
              .map((day) => [
                formatDay(day.day),
                day.offHours === null ? 'Worn too little to tell' : formatHours(day.offHours),
                day.dyskinesiaHours === null ? '' : formatHours(day.dyskinesiaHours),
                formatPercent(day.wearTime),
              ])}
          />
        </>
      ) : (
        <PanelState
          isPending={isPending}
          error={error}
          onRetry={() => void refetch()}
          what="OFF time trend"
          heightClass="h-64"
        />
      )}
    </ChartPanel>
  );
}
