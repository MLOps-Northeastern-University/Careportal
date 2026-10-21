import { TrendingDownIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import type { MonitoringSummary } from '../model/monitoring';
import { summaryTiles, type TileTone } from '../model/summaryTiles';

/** How each tone looks and is announced: an icon and words as well as colour. */
const TONES: Record<TileTone, { className: string; icon?: LucideIcon; spoken?: string }> = {
  neutral: { className: 'text-muted-foreground' },
  worse: { className: 'text-destructive', icon: TriangleAlertIcon, spoken: 'Worse' },
  better: {
    className: 'text-emerald-700 dark:text-emerald-400',
    icon: TrendingDownIcon,
    spoken: 'Better',
  },
  data_issue: {
    className: 'text-amber-700 dark:text-amber-400',
    icon: TriangleAlertIcon,
    spoken: 'Data issue',
  },
};

/** The four headline numbers: OFF time, dyskinesia, dose adherence and wear time. */
export function SummaryTiles({ summary }: { summary: MonitoringSummary }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-sm text-muted-foreground">
        Averages over the last {summary.periodDays} days
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
        {summaryTiles(summary).map((tile) => {
          const tone = TONES[tile.tone];
          const Icon = tone.icon;
          return (
            <div key={tile.id} className="min-w-0 space-y-1">
              <dt className="text-sm text-muted-foreground">{tile.label}</dt>
              <dd className="text-3xl font-semibold tracking-tight">
                {tile.value ?? (
                  <span className="text-base font-normal text-muted-foreground">—</span>
                )}
              </dd>
              <dd className={cn('flex items-start gap-1.5 text-sm', tone.className)}>
                {Icon && <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
                <span>
                  {tone.spoken && <span className="sr-only">{tone.spoken}: </span>}
                  {tile.detail}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
