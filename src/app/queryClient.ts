import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isAbort, NetworkError } from '@/api/errors';

const MAX_RETRIES = 2;

/**
 * Retry network failures, server errors (5xx) and rate limits (429), at most twice.
 * Other 4xx errors mean the request itself is wrong, and any other error is a bug in
 * the portal, so repeating either can't help.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  if (error instanceof NetworkError) return true;
  if (error instanceof ApiError) return error.status >= 500 || error.status === 429;
  return false;
}

interface QueryClientOptions {
  /** Called when the Backend says the sign-in is missing or no longer valid (401). */
  onUnauthorized?: () => void;
}

export function createQueryClient({ onUnauthorized }: QueryClientOptions = {}): QueryClient {
  // A 401 on any call means the session is over: sign out once, rather than every
  // screen showing its own error.
  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) onUnauthorized?.();
    // A fault in the portal, not the Backend or the network: log it to be found and
    // fixed. Errors hold code details, never the data being shown.
    if (!(error instanceof ApiError || error instanceof NetworkError || isAbort(error))) {
      console.error('[MedNova] Unexpected error loading or saving data:', error);
    }
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        // Data stays in memory only, and is dropped 5 minutes after no screen uses it.
        gcTime: 5 * 60_000,
      },
      // Saving twice could create duplicates, so writes are never retried automatically.
      mutations: { retry: false },
    },
  });
}
