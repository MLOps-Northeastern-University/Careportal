import createClient, { type Middleware } from 'openapi-fetch';
import { config } from '@/config';
import { getAccessToken } from './accessToken';
import { ApiError, isAbort, messageFromErrorBody, NetworkError } from './errors';
import type { paths } from './generated/backend';
import type { paths as proposedPaths } from './generated/proposed';

/** Sends the signed-in user's token with every call, read fresh each time so it's never stale. */
const signIn: Middleware = {
  async onRequest({ request }) {
    const token = await getAccessToken();
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    return request;
  },
};

/**
 * Every request goes through here. fetch is looked up on each call rather than
 * captured at startup, so anything that wraps it later (the fake API in tests and
 * development, monitoring tools) is used. A request that can't reach the Backend
 * becomes a NetworkError; a cancelled one stays as it is.
 */
async function send(request: Request): Promise<Response> {
  try {
    return await globalThis.fetch(request);
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new NetworkError(error);
  }
}

/**
 * The one client for the Backend API. Every path, parameter and response is
 * type-checked against the generated contract, so a Backend change that breaks
 * a call fails the build. Feature API modules use it; screens never do.
 */
export const backend = createClient<paths>({
  baseUrl: config.apiBaseUrl,
  fetch: send,
});
backend.use(signIn);

/**
 * The same Backend, for endpoints Careportal has proposed but the Backend doesn't
 * have yet (openapi/proposed.json, explained in openapi/PROPOSED.md). Typed the
 * same way. Once the Backend builds one, its path moves to backend.json and its
 * call switches to `backend`: the compiler then checks it against what was built.
 */
export const proposedBackend = createClient<proposedPaths>({
  baseUrl: config.apiBaseUrl,
  fetch: send,
});
proposedBackend.use(signIn);

interface CallResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * The data of a successful call, or an ApiError carrying the status and the
 * Backend's own message. Network failures arrive as NetworkError (from send), so
 * the retry policy and the messages can tell them apart.
 */
export async function unwrap<T>(call: Promise<CallResult<T>>): Promise<T> {
  const { data, error, response } = await call;
  if (response.ok) return data as T;

  const fallback = response.statusText || `Request failed with status ${response.status}`;
  throw new ApiError(response.status, messageFromErrorBody(error, fallback));
}
