import { useEffect, useState } from 'react';
import { config } from '@/config';

// Checked again this often while the page is open.
const HEALTH_POLL_MS = 60_000;

/**
 * Whether the Backend answers GET /health (no sign-in needed). /health, not /healthz: on
 * Cloud Run, Google's front end answers /healthz itself, before the request reaches the API.
 */
export async function backendIsUp(signal?: AbortSignal): Promise<boolean> {
  try {
    // fetch, not the API client: no sign-in to send, and a refusal is an answer, not an error.
    const response = await globalThis.fetch(`${config.apiBaseUrl}/health`, { signal });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * True or false once known, checked every minute; undefined while the first check is on
 * its way. Kept in the component, not the query cache, which signing out empties of
 * everything (and this holds nothing about anyone).
 */
export function useBackendUp(): boolean | undefined {
  const [up, setUp] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    const check = () =>
      void backendIsUp(controller.signal).then((answer) => {
        if (!controller.signal.aborted) setUp(answer);
      });
    check();
    const timer = setInterval(check, HEALTH_POLL_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, []);
  return up;
}
