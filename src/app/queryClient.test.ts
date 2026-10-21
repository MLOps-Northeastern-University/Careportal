import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { createQueryClient, shouldRetry } from './queryClient';

describe('shouldRetry', () => {
  it('retries network failures', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true);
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
});
