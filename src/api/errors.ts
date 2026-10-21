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
