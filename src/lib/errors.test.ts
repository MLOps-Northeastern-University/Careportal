import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError, NotAvailableError } from '@/api/errors';
import { userFacingMessage } from './errors';

describe('userFacingMessage', () => {
  it("says a feature the Backend hasn't built is not available yet, not that it failed", () => {
    expect(userFacingMessage(new NotAvailableError(404))).toBe(
      "This part of MedNova isn't available yet.",
    );
  });

  it("shows the Backend's own message for a refused request", () => {
    expect(userFacingMessage(new ApiError(404, 'No patient with this ID.'))).toBe(
      'No patient with this ID.',
    );
  });

  it('keeps server errors calm and general', () => {
    expect(userFacingMessage(new ApiError(503, 'upstream timeout'))).toBe(
      'The server had a problem. Please try again in a moment.',
    );
  });

  it('blames the connection only when the Backend really was out of reach', () => {
    expect(userFacingMessage(new NetworkError(new TypeError('Failed to fetch')))).toBe(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(userFacingMessage(new TypeError('Cannot read properties of undefined'))).toBe(
      'Something went wrong on this page. Reloading it usually fixes this.',
    );
  });
});
