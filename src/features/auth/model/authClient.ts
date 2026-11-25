import type { SignOutReason, StaffUser } from './session';

/**
 * Everything the portal needs from a sign-in service. The app depends on this,
 * never on Firebase directly, so the service can be swapped: a fake one in
 * development and tests, Firebase in production.
 */
export interface AuthClient {
  /** What the portal shows; `status` is "loading" while a saved session is being checked. */
  getSnapshot(): AuthSnapshot;
  /** Called whenever the snapshot changes. Returns a function that stops listening. */
  subscribe(listener: () => void): () => void;
  /** Throws SignInError for a wrong password, a disabled account and so on. */
  signIn(email: string, password: string): Promise<StaffUser>;
  signOut(reason: SignOutReason): Promise<void>;
  /** Sends a reset email if the account exists. Says nothing either way, so accounts can't be probed. */
  sendPasswordReset(email: string): Promise<void>;
  /** A current ID token for API calls, refreshed when needed. Null when signed out. */
  getIdToken(): Promise<string | null>;
  /** Accounts to try, shown on the sign-in page. Only the fake client in development has them. */
  readonly demoAccounts?: readonly DemoAccount[];
}

export interface AuthSnapshot {
  status: 'loading' | 'signed_in' | 'signed_out';
  user: StaffUser | null;
  /** Why the last session ended, until the next sign-in. */
  endedBecause: SignOutReason | null;
}

export interface DemoAccount {
  email: string;
  password: string;
  description: string;
}

export type SignInErrorCode =
  | 'wrong_credentials'
  | 'not_hospital_account'
  | 'no_portal_access'
  | 'account_disabled'
  | 'too_many_attempts'
  | 'unavailable'
  | 'not_configured';

/** What to tell someone whose sign-in failed. Never says which part was wrong. */
export const SIGN_IN_MESSAGES: Record<SignInErrorCode, string> = {
  wrong_credentials: 'That email and password don’t match an account.',
  not_hospital_account: 'Please sign in with your hospital account.',
  no_portal_access:
    "This account can't use the care portal. If you're on the care team, ask an admin for access. Patients use the CareLoop app.",
  account_disabled: 'This account has been turned off. Ask an admin if you need it back.',
  too_many_attempts: 'Too many tries. Wait a few minutes, or reset your password.',
  unavailable: "Sign-in isn't available right now. Please try again in a moment.",
  not_configured:
    "Sign-in isn't set up for this version of the portal yet. Please contact support.",
};

export class SignInError extends Error {
  readonly code: SignInErrorCode;

  constructor(code: SignInErrorCode) {
    super(SIGN_IN_MESSAGES[code]);
    this.name = 'SignInError';
    this.code = code;
  }
}
