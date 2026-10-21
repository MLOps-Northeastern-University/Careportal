import { useMemo } from 'react';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { useChartTheme } from '@/components/charts/theme';
import { useDoseResponse } from '../api/queries';
import { describeOnWindow, doseResponseChart, formatFromDose } from '../charts/doseResponse';
import { ChartPanel, PanelState } from './ChartPanel';

// The table shows every half hour; the chart has the finer detail.
const TABLE_STEP_MINUTES = 30;

/** How symptoms change around a dose of the main Parkinson's medicine, now and in the first week. */
export function DoseResponsePanel({ patientId }: { patientId: string }) {
  const { data, error, isPending, refetch } = useDoseResponse(patientId);
  const theme = useChartTheme();
  const chart = useMemo(() => (data ? doseResponseChart(data, theme) : null), [data, theme]);

  if (data && data.medicineName === null) {
    return (
      <ChartPanel
        title="Dose response"
        description="No Parkinson's medicine is scheduled, so there are no doses to compare."
      >
        {null}
      </ChartPanel>
    );
  }

  return (
    <ChartPanel
      title="Dose response"
      description={data ? describeOnWindow(data) : 'Average tremor estimate around a dose.'}
    >
      {chart && data ? (
        <>
          <ChartLegend items={chart.legend} />
          <Chart option={chart.option} label={chart.label} className="h-64" />
          <ChartTable
            caption="Average tremor estimate by time from a dose"
            columns={[
              'From dose',
              `Last ${data.periodDays} days`,
              ...(data.baselinePoints ? ['First week'] : []),
            ]}
            rows={data.points
              .filter((point) => point.minutes % TABLE_STEP_MINUTES === 0)
              .map((point) => [
                formatFromDose(point.minutes),
                point.tremor.toFixed(1),
                ...(data.baselinePoints
                  ? [
                      data.baselinePoints
                        .find((b) => b.minutes === point.minutes)
                        ?.tremor.toFixed(1) ?? '',
                    ]
                  : []),
              ])}
          />
        </>
      ) : (
        <PanelState
          isPending={isPending}
          error={error}
          onRetry={() => void refetch()}
          what="dose response"
          heightClass="h-64"
        />
      )}
    </ChartPanel>
  );
}
