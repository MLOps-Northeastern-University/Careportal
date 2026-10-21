import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/errors';

const MAX_RETRIES = 2;

/**
 * Retry network failures, server errors (5xx) and rate limits (429), at most twice.
 * Other 4xx errors mean the request itself is wrong, so repeating it can't help.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false;
  if (error instanceof ApiError) return error.status >= 500 || error.status === 429;
  return true;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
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
