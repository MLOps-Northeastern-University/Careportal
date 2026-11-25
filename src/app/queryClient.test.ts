import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from '@/api/errors';
import { createQueryClient, shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it('retries network failures', () => {
    expect(shouldRetry(0, new NetworkError(new TypeError('Failed to fetch')))).toBe(true);
  });

  it('retries server errors and rate limits', () => {
    expect(shouldRetry(0, new ApiError(503, 'Unavailable'))).toBe(true);
    expect(shouldRetry(0, new ApiError(429, 'Too many requests'))).toBe(true);
  });

  it('never retries other client errors', () => {
    for (const status of [400, 401, 403, 404, 409, 422]) {
      expect(shouldRetry(0, new ApiError(status, 'Client error'))).toBe(false);
    }
  });

  it('stops after two retries', () => {
    expect(shouldRetry(1, new ApiError(500, 'Server error'))).toBe(true);
    expect(shouldRetry(2, new ApiError(500, 'Server error'))).toBe(false);
  });
});

describe('createQueryClient', () => {
  it('never retries writes', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });

  it('reports a missing or expired sign-in, from reads and writes', async () => {
    const onUnauthorized = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthorized });

    await client
      .fetchQuery({ queryKey: ['x'], queryFn: () => Promise.reject(new ApiError(401, 'No')) })
      .catch(() => undefined);
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(new ApiError(401, 'No')) })
      .execute(undefined)
      .catch(() => undefined);

    expect(onUnauthorized).toHaveBeenCalledTimes(2);
  });

  it('leaves other errors to the screen that made the call', async () => {
    const onUnauthorized = vi.fn<() => void>();
    const client = createQueryClient({ onUnauthorized });

    await client
      .fetchQuery({ queryKey: ['x'], queryFn: () => Promise.reject(new ApiError(403, 'No')) })
      .catch(() => undefined);

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});

describe('a fault in the portal', () => {
  it("isn't retried, as trying again gives the same result", () => {
    expect(
      shouldRetry(0, new TypeError("Cannot read properties of undefined (reading 'id')")),
    ).toBe(false);
  });
});
