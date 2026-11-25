import { config } from '@/config';
import { createUnavailableAuthClient, type AuthClient } from '@/features/auth';

/**
 * The sign-in service for this build:
 * - with the fake API (development), a fake one that knows the demo accounts;
 * - with VITE_DEV_AUTH (development, a real Backend on this laptop), any hospital email;
 * - with Firebase's web settings, Firebase;
 * - otherwise none, and every sign-in says it isn't set up.
 */
export async function createAuthClient(): Promise<AuthClient> {
  // import.meta.env.DEV is false in production builds, so these two branches and
  // their clients are dropped from them.
  if (import.meta.env.DEV && config.useFakeApi) {
    const { createFakeAuthClient } = await import('@/mocks/fakeAuthClient');
    return createFakeAuthClient({ persist: true });
  }
  // A real Backend on this laptop with DEV_AUTH=true. Only when asked for, so it
  // comes before Firebase.
  if (import.meta.env.DEV && config.devAuth) {
    const { createDevBackendAuthClient } = await import('@/features/auth/devBackendAuthClient');
    return createDevBackendAuthClient();
  }
  if (config.firebase) {
    // Straight from the file, not the feature's index, so the Firebase SDK is only
    // loaded when it's used and stays out of the index's other imports.
    const { createFirebaseClient } = await import('@/features/auth/firebase');
    return createFirebaseClient(config.firebase);
  }
  return createUnavailableAuthClient();
}
