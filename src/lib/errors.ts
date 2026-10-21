/** A readable message for any thrown value. Only for developers; never shown to users in production. */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
