import { useMemo, useState } from 'react';
import { Chart } from '@/components/charts/Chart';
import { ChartLegend } from '@/components/charts/ChartLegend';
import { ChartTable } from '@/components/charts/ChartTable';
import { useChartTheme } from '@/components/charts/theme';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useMonitoringDay } from '../api/queries';
import { timelineChart, timelineHours } from '../charts/timeline';
import { browserTimeZone, recentDays } from '../model/days';
import type { MonitoringSummary } from '../model/monitoring';
import { ChartPanel, PanelState } from './ChartPanel';

interface SymptomTimelineProps {
  patientId: string;
  summary: Pick<MonitoringSummary, 'firstDay' | 'lastDay' | 'timezone'>;
  now: Date;
}

/** One day of watch estimates, doses and check-ins, with the last few days to pick from. */
export function SymptomTimeline({ patientId, summary, now }: SymptomTimelineProps) {
  const { firstDay, lastDay, timezone } = summary;
  const days = useMemo(
    () => (firstDay && lastDay ? recentDays({ firstDay, lastDay }, now, timezone) : []),
    [firstDay, lastDay, now, timezone],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? days[0]?.day ?? null;
  const dayLabel = days.find((option) => option.day === day)?.label ?? '';

  const { data, error, isPending, isPlaceholderData, refetch } = useMonitoringDay(patientId, day);
  const theme = useChartTheme();
  const chart = useMemo(
    () => (data ? timelineChart(data, dayLabel, now, theme) : null),
    [data, dayLabel, now, theme],
  );
  const hours = useMemo(() => (data ? timelineHours(data, now) : []), [data, now]);

  const inOtherZone = browserTimeZone() !== timezone;

  return (
    <ChartPanel
      title="Symptom timeline"
      description={
        <>
          Watch estimates through the day, with doses and check-ins.
          {inOtherZone && ` Times are the patient's own (${timezone}).`}
        </>
      }
      actions={
        days.length > 1 && (
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            aria-label="Day to show"
            value={day ?? ''}
            // Clicking the shown day again would clear the choice. Ignore that.
            onValueChange={(value) => value && setPicked(value)}
          >
            {days.map((option) => (
              <ToggleGroupItem key={option.day} value={option.day}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )
      }
    >
      {chart && data ? (
        <>
          <ChartLegend items={chart.legend} />
          {/* While another day loads, the last one stays, faded, so the page doesn't jump. */}
          <div className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}>
            <Chart option={chart.option} label={chart.label} className="h-80" />
          </div>
          <ChartTable
            caption={`Symptoms by hour, ${dayLabel}`}
            columns={[
              'Hour',
              'Tremor estimate (average)',
              'Dyskinesia likelihood (highest)',
              'Doses',
            ]}
            rows={hours.map((hour) => [
              hour.hour,
              hour.tremor === null ? 'Watch not worn' : hour.tremor.toFixed(1),
              hour.dyskinesia === null ? '' : formatPercent(hour.dyskinesia),
              hour.doses.join('; '),
            ])}
          />
        </>
      ) : (
        <PanelState
          isPending={isPending}
          error={error}
          onRetry={() => void refetch()}
          what="symptom timeline"
          heightClass="h-80"
        />
      )}
    </ChartPanel>
  );
}
