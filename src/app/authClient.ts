import { config } from '@/config';
import { createUnavailableAuthClient, type AuthClient } from '@/features/auth';

/**
 * The sign-in service for this build. With the fake API (development), a fake
 * one that knows the demo accounts. Otherwise none yet: the Firebase client is
 * added once the Firebase project's web settings are available.
 */
export async function createAuthClient(): Promise<AuthClient> {
  // import.meta.env.DEV is false in production builds, so this branch and the
  // fake client are dropped from them.
  if (import.meta.env.DEV && config.useFakeApi) {
    const { createFakeAuthClient } = await import('@/mocks/fakeAuthClient');
    return createFakeAuthClient({ persist: true });
  }
  // A real Backend on this laptop with DEV_AUTH=true, before Firebase is set up.
  if (import.meta.env.DEV && config.devAuth) {
    const { createDevBackendAuthClient } = await import('@/features/auth/devBackendAuthClient');
    return createDevBackendAuthClient();
  }
  return createUnavailableAuthClient();
}
