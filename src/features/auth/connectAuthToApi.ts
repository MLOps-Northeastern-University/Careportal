import { setAccessTokenSource } from '@/api/accessToken';
import type { AuthClient } from './model/authClient';

/**
 * Send API calls with this client's token. Called once where the client is made
 * (main.tsx, test/render.tsx), before anything renders, so no request goes out without it.
 */
export function connectAuthToApi(client: AuthClient): void {
  setAccessTokenSource(() => client.getIdToken());
}
