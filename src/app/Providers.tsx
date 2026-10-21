import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { AppErrorFallback } from '@/components/AppErrorFallback';
import { TooltipProvider } from '@/components/ui/tooltip';

interface ProvidersProps {
  queryClient: QueryClient;
  children: ReactNode;
}

/** Everything every screen needs: crash protection, the data cache and tooltips. */
export function Providers({ queryClient, children }: ProvidersProps) {
  return (
    <ErrorBoundary FallbackComponent={AppErrorFallback}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>{children}</TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
