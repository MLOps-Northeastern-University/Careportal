import { useId, type ReactNode } from 'react';
import { ErrorState } from '@/components/states/ErrorState';
import { Skeleton } from '@/components/ui/skeleton';
import { userFacingMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

interface ChartPanelProps {
  title: string;
  description?: ReactNode;
  /** Controls beside the title, e.g. which day to show. */
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A titled section holding one chart, its legend and its table view. */
export function ChartPanel({ title, description, actions, className, children }: ChartPanelProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn('min-w-0 space-y-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id={headingId} className="text-lg font-semibold tracking-tight">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

interface PanelStateProps {
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  what: string;
  /** Height of the placeholder, to match the chart and avoid a jump. */
  heightClass: string;
}

/** The loading or error state in place of a chart. Null once there's data. */
export function PanelState({ isPending, error, onRetry, what, heightClass }: PanelStateProps) {
  if (isPending) {
    return (
      <div role="status" aria-label={`Loading ${what}`}>
        <Skeleton className={cn('w-full', heightClass)} />
      </div>
    );
  }
  return (
    <ErrorState
      title={`Couldn't load the ${what}`}
      message={userFacingMessage(error)}
      onRetry={onRetry}
    />
  );
}
