import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { EChartProps } from './EChart';

// The chart library loads with the first chart on screen, not with the app.
const EChart = lazy(() => import('./EChart'));

/** A chart, with a placeholder of the same size while the chart library loads. */
export function Chart({ className, ...props }: EChartProps) {
  return (
    <Suspense fallback={<Skeleton className={cn('w-full', className)} />}>
      <EChart className={cn('w-full', className)} {...props} />
    </Suspense>
  );
}
