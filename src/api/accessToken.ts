/**
 * Where API calls get the signed-in user's token. The sign-in code sets it
 * (features/auth), so the API layer never depends on how sign-in works.
 */
export type AccessTokenSource = () => Promise<string | null>;

const signedOut: AccessTokenSource = () => Promise.resolve(null);
let source: AccessTokenSource = signedOut;

/** Use `next` for every API call from now on. Returns a function that puts back the previous one. */
export function setAccessTokenSource(next: AccessTokenSource): () => void {
  const previous = source;
  source = next;
  return () => {
    source = previous;
  };
}

export function getAccessToken(): Promise<string | null> {
  return source();
}
