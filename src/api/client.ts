import createClient from 'openapi-fetch';
import { config } from '@/config';
import { ApiError, messageFromErrorBody } from './errors';
import type { paths } from './generated/backend';
import type { paths as proposedPaths } from './generated/proposed';

/**
 * The one client for the Backend API. Every path, parameter and response is
 * type-checked against the generated contract, so a Backend change that breaks
 * a call fails the build. Feature API modules use it; screens never do.
 */
export const backend = createClient<paths>({
  baseUrl: config.apiBaseUrl,
  // Look up fetch on every call instead of capturing it once at startup, so anything that
  // wraps fetch later (the fake API in tests and development, monitoring tools) is used.
  fetch: (request) => globalThis.fetch(request),
});

/**
 * The same Backend, for endpoints Careportal has proposed but the Backend doesn't
 * have yet (openapi/proposed.json, explained in openapi/PROPOSED.md). Typed the
 * same way. Once the Backend builds one, its path moves to backend.json and its
 * call switches to `backend`: the compiler then checks it against what was built.
 */
export const proposedBackend = createClient<proposedPaths>({
  baseUrl: config.apiBaseUrl,
  fetch: (request) => globalThis.fetch(request),
});

interface CallResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * The data of a successful call, or an ApiError carrying the status and the
 * Backend's own message. Network failures are left as they are (a TypeError),
 * so the retry policy can tell them apart.
 */
export async function unwrap<T>(call: Promise<CallResult<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (response.ok) return data as T;

  const fallback = response.statusText || `Request failed with status ${response.status}`;
  throw new ApiError(response.status, messageFromErrorBody(error, fallback));
}
