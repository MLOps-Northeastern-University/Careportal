import {
  SignInError,
  type AuthClient,
  type AuthSnapshot,
  type DemoAccount,
} from '@/features/auth/model/authClient';
import type { SignOutReason, StaffUser } from '@/features/auth/model/session';
import { DEMO_PASSWORD, fakeAccountsDb, fakeIdToken, type FakeAccount } from './fakeAccounts';
import { fakeAudit } from './fakeAudit';

/*
 * A sign-in service that behaves like Firebase's, for development and tests.
 * Development only: main.tsx loads it only when the fake API is on, so it never
 * ships. Like Firebase with session persistence, a reload keeps you signed in
 * and closing the tab signs you out.
 */

const SESSION_KEY = 'mednova.fake-sign-in';
// Firebase locks an account for a while after repeated wrong passwords.
const MAX_WRONG_PASSWORDS = 5;

interface FakeAuthOptions {
  /** Start signed in as this account (tests). */
  signedInAs?: string | null;
  /** Remember the session across reloads, in sessionStorage (the browser). */
  persist?: boolean;
}

function toStaffUser(account: FakeAccount): StaffUser {
  return {
    uid: account.uid,
    email: account.email,
    displayName: account.displayName,
    role: account.role,
  };
}

function readSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSession(uid: string | null) {
  try {
    if (uid) sessionStorage.setItem(SESSION_KEY, uid);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked (private window): the session just won't survive a reload.
  }
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: 'nurse@mednova-hospital.org', password: DEMO_PASSWORD, description: 'Nurse' },
  { email: 'doctor@mednova-hospital.org', password: DEMO_PASSWORD, description: 'Doctor' },
  { email: 'admin@mednova-hospital.org', password: DEMO_PASSWORD, description: 'Admin' },
  {
    email: 'newstaff@mednova-hospital.org',
    password: DEMO_PASSWORD,
    description: 'No role yet: refused',
  },
];

export function createFakeAuthClient({
  signedInAs,
  persist = false,
}: FakeAuthOptions = {}): AuthClient {
  const listeners = new Set<() => void>();
  const wrongPasswords = new Map<string, number>();

  const startUid = signedInAs === undefined ? (persist ? readSession() : null) : signedInAs;
  const startAccount = startUid ? fakeAccountsDb.byUid(startUid) : undefined;
  let snapshot: AuthSnapshot = {
    status: startAccount && !startAccount.disabled ? 'signed_in' : 'signed_out',
    user: startAccount && !startAccount.disabled ? toStaffUser(startAccount) : null,
    endedBecause: null,
  };

  const update = (next: AuthSnapshot) => {
    snapshot = next;
    if (persist) writeSession(next.user?.uid ?? null);
    for (const listener of listeners) listener();
  };

  return {
    demoAccounts: DEMO_ACCOUNTS,

    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async signIn(email, password) {
      const account = fakeAccountsDb.byEmail(email);
      const key = email.trim().toLowerCase();
      if ((wrongPasswords.get(key) ?? 0) >= MAX_WRONG_PASSWORDS) {
        throw new SignInError('too_many_attempts');
      }
      if (!account || password !== DEMO_PASSWORD) {
        wrongPasswords.set(key, (wrongPasswords.get(key) ?? 0) + 1);
        throw new SignInError('wrong_credentials');
      }
      if (account.disabled) throw new SignInError('account_disabled');

      wrongPasswords.delete(key);
      const signedIn =
        fakeAccountsDb.update(account.uid, { lastSignInAt: new Date().toISOString() }) ?? account;
      fakeAudit.record(signedIn, 'signed_in');
      const user = toStaffUser(signedIn);
      update({ status: 'signed_in', user, endedBecause: null });
      return user;
    },

    async signOut(reason: SignOutReason) {
      update({ status: 'signed_out', user: null, endedBecause: reason });
    },

    async sendPasswordReset() {
      // Firebase sends an email if the account exists. Nothing to send here.
    },

    async getIdToken() {
      return snapshot.user ? fakeIdToken(snapshot.user.uid) : null;
    },
  };
}
