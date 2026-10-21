import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { AppErrorFallback } from '@/components/AppErrorFallback';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AuthProvider, type AuthClient } from '@/features/auth';

interface ProvidersProps {
  queryClient: QueryClient;
  authClient: AuthClient;
  children: ReactNode;
}

/** Everything every screen needs: crash protection, the data cache, sign-in and tooltips. */
export function Providers({ queryClient, authClient, children }: ProvidersProps) {
  return (
    <ErrorBoundary FallbackComponent={AppErrorFallback}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider client={authClient}>
          <TooltipProvider>{children}</TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
