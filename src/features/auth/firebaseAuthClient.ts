import {
  SignInError,
  type AuthClient,
  type AuthSnapshot,
  type SignInErrorCode,
} from './model/authClient';
import type { SignOutReason, StaffRole, StaffUser } from './model/session';

/*
 * Staff sign-in through Firebase Authentication (ARCHITECTURE.md, "Login and security").
 *
 * This file holds the rules and talks to Firebase only through FirebaseAuthPort,
 * so tests can play every case. firebase.ts connects the port to the real SDK.
 */

/** The parts of a Firebase user the portal reads. The SDK's User has all of them. */
export interface FirebaseUserLike {
  readonly uid: string;
  readonly email: string | null;
  readonly displayName: string | null;
  getIdToken(forceRefresh?: boolean): Promise<string>;
  getIdTokenResult(
    forceRefresh?: boolean,
  ): Promise<{ claims: Record<string, unknown>; signInProvider: string | null }>;
}

/** The Firebase Authentication calls the portal makes. */
export interface FirebaseAuthPort {
  /** Called with the signed-in user, or null, now and whenever that changes. */
  onIdTokenChanged(listener: (user: FirebaseUserLike | null) => void): () => void;
  currentUser(): FirebaseUserLike | null;
  signInWithEmailAndPassword(email: string, password: string): Promise<FirebaseUserLike>;
  signOut(): Promise<void>;
  sendPasswordResetEmail(email: string): Promise<void>;
}

const STAFF_ROLES: readonly StaffRole[] = ['nurse', 'doctor', 'admin'];

/** Staff sign in with email and password, the only method the Backend accepts for them. */
const STAFF_SIGN_IN_PROVIDER = 'password';

function firebaseCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
}

// Firebase's error codes, and what the person signing in is told. A wrong email and a
// wrong password get the same answer, so accounts can't be probed.
const SIGN_IN_ERRORS: Record<string, SignInErrorCode> = {
  'auth/invalid-credential': 'wrong_credentials',
  'auth/invalid-login-credentials': 'wrong_credentials',
  'auth/wrong-password': 'wrong_credentials',
  'auth/user-not-found': 'wrong_credentials',
  'auth/invalid-email': 'wrong_credentials',
  'auth/user-disabled': 'account_disabled',
  'auth/too-many-requests': 'too_many_attempts',
  'auth/network-request-failed': 'unavailable',
  'auth/internal-error': 'unavailable',
  'auth/timeout': 'unavailable',
  // The Firebase project or these settings are wrong: nothing the person can fix.
  'auth/invalid-api-key': 'not_configured',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'not_configured',
  'auth/operation-not-allowed': 'not_configured',
  'auth/configuration-not-found': 'not_configured',
  'auth/unauthorized-domain': 'not_configured',
  'auth/app-not-authorized': 'not_configured',
};

function toSignInError(error: unknown): SignInError {
  const code = SIGN_IN_ERRORS[firebaseCode(error)] ?? 'unavailable';
  if (code === 'not_configured' || code === 'unavailable') {
    // For whoever runs the portal. The person signing in sees the plain message only.
    console.error('[MedNova] Firebase sign-in failed:', firebaseCode(error) || error);
  }
  return new SignInError(code);
}

/** Firebase's errors that mean the session can't continue: the person must sign in again. */
const SESSION_OVER = new Set([
  'auth/user-token-expired',
  'auth/user-disabled',
  'auth/user-not-found',
  'auth/invalid-user-token',
  'auth/requires-recent-login',
]);

function toRole(value: unknown): StaffRole | null {
  return STAFF_ROLES.includes(value as StaffRole) ? (value as StaffRole) : null;
}

/**
 * Who this Firebase user is to the portal. Role comes from the custom claim an admin
 * set; anything else (a patient's Google or anonymous sign-in, no claim, an unknown
 * claim) gets no role, so the portal lets them no further than the Backend would.
 */
async function toStaffUser(user: FirebaseUserLike, forceRefresh: boolean): Promise<StaffUser> {
  const { claims, signInProvider } = await user.getIdTokenResult(forceRefresh);
  const email = user.email ?? '';
  return {
    uid: user.uid,
    email,
    displayName: user.displayName?.trim() || email,
    role: email && signInProvider === STAFF_SIGN_IN_PROVIDER ? toRole(claims.role) : null,
  };
}

function sameUser(a: StaffUser | null, b: StaffUser | null): boolean {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.uid === b.uid &&
      a.email === b.email &&
      a.displayName === b.displayName &&
      a.role === b.role)
  );
}

export function createFirebaseAuthClient(port: FirebaseAuthPort): AuthClient {
  const listeners = new Set<() => void>();
  let snapshot: AuthSnapshot = { status: 'loading', user: null, endedBecause: null };
  // Why the portal itself is ending the session, so the sign-in page can say so.
  let endingBecause: SignOutReason | null = null;
  // Each change from Firebase gets a number, so a slow claims lookup can't overwrite a newer one.
  let latestChange = 0;

  const update = (next: AuthSnapshot) => {
    if (
      next.status === snapshot.status &&
      next.endedBecause === snapshot.endedBecause &&
      sameUser(next.user, snapshot.user)
    ) {
      return;
    }
    snapshot = next;
    for (const listener of listeners) listener();
  };

  const signedOut = (reason: SignOutReason | null) =>
    update({ status: 'signed_out', user: null, endedBecause: reason });

  // Firebase tells us about the saved session at start, every sign-in and sign-out, and
  // every token refresh (which is how a changed role arrives).
  port.onIdTokenChanged((firebaseUser) => {
    const change = ++latestChange;
    if (!firebaseUser) {
      // Ended by us (sign-out, idle, a 401), or by Firebase while signed in (the account
      // was turned off or its sessions revoked): either way, sign in again.
      const reason =
        endingBecause ??
        (snapshot.status === 'signed_in' ? 'session_expired' : snapshot.endedBecause);
      endingBecause = null;
      signedOut(reason);
      return;
    }
    toStaffUser(firebaseUser, false).then(
      (user) => {
        if (change === latestChange) update({ status: 'signed_in', user, endedBecause: null });
      },
      () => {
        // Can't read the account (revoked, or no network at start): don't guess, sign in again.
        if (change === latestChange) void endSession('session_expired');
      },
    );
  });

  async function endSession(reason: SignOutReason) {
    endingBecause = reason;
    // Say so at once: the data cache is cleared on this, before Firebase finishes.
    signedOut(reason);
    try {
      await port.signOut();
    } catch (error) {
      // The page already shows signed out and holds no data. Firebase's own state is
      // cleared at the latest when the tab closes (session persistence).
      console.error('[MedNova] Firebase sign-out failed:', firebaseCode(error) || error);
    }
  }

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async signIn(email, password) {
      let firebaseUser: FirebaseUserLike;
      try {
        firebaseUser = await port.signInWithEmailAndPassword(email, password);
      } catch (error) {
        throw toSignInError(error);
      }
      // One forced refresh, so a role an admin just granted is in the token.
      let user: StaffUser;
      try {
        user = await toStaffUser(firebaseUser, true);
      } catch (error) {
        await endSession('signed_out');
        throw toSignInError(error);
      }
      ++latestChange;
      update({ status: 'signed_in', user, endedBecause: null });
      return user;
    },

    signOut: (reason) => endSession(reason),

    async sendPasswordReset(email) {
      try {
        await port.sendPasswordResetEmail(email);
      } catch (error) {
        const code = toSignInError(error).code;
        // An unknown or malformed address gets the same silence as a known one.
        if (code === 'wrong_credentials') return;
        throw new SignInError(code);
      }
    },

    async getIdToken() {
      const user = port.currentUser();
      if (!user || snapshot.status !== 'signed_in') return null;
      try {
        // Fresh each call: the SDK hands back the saved token, or refreshes it near expiry.
        return await user.getIdToken();
      } catch (error) {
        if (SESSION_OVER.has(firebaseCode(error))) {
          await endSession('session_expired');
          return null;
        }
        // No network and the like: let this call fail, without ending the session.
        throw error;
      }
    },
  };
}
