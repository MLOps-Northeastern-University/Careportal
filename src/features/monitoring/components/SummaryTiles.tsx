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
    className: 'text-primary',
    icon: TrendingDownIcon,
    spoken: 'Better',
  },
  data_issue: {
    className: 'text-warning',
    icon: TriangleAlertIcon,
    spoken: 'Data issue',
  },
};

/**
 * The four headline numbers: OFF time, dyskinesia, dose adherence and wear time.
 * Compact, two to a row, for the patient's overview.
 */
export function SummaryTiles({
  summary,
  compact = false,
}: {
  summary: MonitoringSummary;
  compact?: boolean;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={cn('space-y-3', compact && '@container')}>
      <h3 id={headingId} className="text-sm text-muted-foreground">
        Averages over the last {summary.periodDays} days
      </h3>
      <dl
        className={cn(
          'grid grid-cols-2 gap-x-6 gap-y-5',
          // Compact, the overview's own width decides (a container query): the notifications
          // pane can make it narrow on a wide screen.
          compact ? '@xl:grid-cols-4' : 'lg:grid-cols-4',
        )}
      >
        {summaryTiles(summary).map((tile) => {
          const tone = TONES[tile.tone];
          const Icon = tone.icon;
          return (
            <div key={tile.id} className="min-w-0 space-y-1">
              <dt className="text-sm text-muted-foreground">{tile.label}</dt>
              <dd className={cn('font-semibold tracking-tight', compact ? 'text-2xl' : 'text-3xl')}>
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
