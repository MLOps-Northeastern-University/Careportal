/** An error response from the Backend API. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * The Backend couldn't be reached at all: offline, the server down, or blocked.
 * Kept apart from every other error, so a bug in the portal is never mistaken for
 * a connection problem.
 */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super("Couldn't reach the Backend.", { cause });
    this.name = 'NetworkError';
  }
}

/** fetch rejects this way when its request is cancelled, e.g. by leaving a screen. */
export function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * The human-readable message in a FastAPI error body. FastAPI sends either
 * `{ "detail": "message" }` or, for invalid input, `{ "detail": [{ "msg": "message", ... }] }`.
 */
export function messageFromErrorBody(body: unknown, fallback: string): string {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return fallback;

  const { detail } = body;
  if (typeof detail === 'string' && detail.trim()) return detail;

  if (Array.isArray(detail)) {
    const [first] = detail as unknown[];
    if (typeof first === 'object' && first !== null && 'msg' in first) {
      const { msg } = first;
      if (typeof msg === 'string' && msg.trim()) return msg;
    }
  }
  return fallback;
}
