import { SignInError, type AuthClient, type AuthSnapshot } from './model/authClient';

const SIGNED_OUT: AuthSnapshot = { status: 'signed_out', user: null, endedBecause: null };

/**
 * For a build with no sign-in service yet. Every sign-in is refused with a clear
 * message, so the portal never looks as if it works when it can't.
 * Firebase replaces this once the project's web settings are added.
 */
export function createUnavailableAuthClient(): AuthClient {
  return {
    getSnapshot: () => SIGNED_OUT,
    subscribe: () => () => {},
    signIn: () => Promise.reject(new SignInError('not_configured')),
    signOut: () => Promise.resolve(),
    sendPasswordReset: () => Promise.reject(new SignInError('not_configured')),
    getIdToken: () => Promise.resolve(null),
  };
}
