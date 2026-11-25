import { ApiError, NetworkError, NotAvailableError } from '@/api/errors';

/** A readable message for any thrown value. Only for developers; never shown to users in production. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * What to tell the user when a request fails. The Backend's 4xx messages are
 * written for users ("No patient with this ID."), so they're shown as they are.
 * Server errors and network failures get a calm, general message instead. Anything
 * else is a fault in the portal itself, so it says so rather than blame the connection.
 */
export function userFacingMessage(error: unknown): string {
  if (error instanceof NotAvailableError) return error.message;
  if (error instanceof ApiError) {
    return error.status >= 500
      ? 'The server had a problem. Please try again in a moment.'
      : error.message;
  }
  if (error instanceof NetworkError) {
    return "Can't reach the server. Check your connection and try again.";
  }
  return 'Something went wrong on this page. Reloading it usually fixes this.';
}
