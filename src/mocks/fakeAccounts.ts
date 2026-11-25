import type { StaffRole } from '@/features/auth/model/session';

/*
 * Firebase, faked: the staff accounts that the fake sign-in (fakeAuthClient.ts)
 * and the fake API (auth.ts) both know. In memory; the admin screens change it.
 * Synthetic people, with the hospital domain the Backend expects.
 */

export interface FakeAccount {
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole | null;
  /** Turned off by an admin: can't sign in, and its tokens stop working. */
  disabled: boolean;
  /** When an admin invited them. */
  createdAt: string;
  lastSignInAt: string | null;
}

/** The one password every demo account uses. Development only. */
export const DEMO_PASSWORD = 'mednova-demo';
const TOKEN_PREFIX = 'fake-id-token.';

function seedAccounts(): FakeAccount[] {
  return [
    {
      uid: 'fake-staff-nurse',
      email: 'nurse@mednova-hospital.org',
      displayName: 'Nina Patel',
      role: 'nurse',
      disabled: false,
      createdAt: '2026-08-15T09:00:00Z',
      lastSignInAt: '2026-10-20T08:02:00Z',
    },
    {
      uid: 'fake-staff-doctor',
      email: 'doctor@mednova-hospital.org',
      displayName: 'Dr Elena Ruiz',
      role: 'doctor',
      disabled: false,
      createdAt: '2026-08-15T09:05:00Z',
      lastSignInAt: '2026-10-20T13:40:00Z',
    },
    {
      uid: 'fake-staff-admin',
      email: 'admin@mednova-hospital.org',
      displayName: 'Alex Morgan',
      role: 'admin',
      disabled: false,
      createdAt: '2026-08-01T10:00:00Z',
      lastSignInAt: '2026-10-19T16:20:00Z',
    },
    {
      uid: 'fake-staff-new',
      email: 'newstaff@mednova-hospital.org',
      displayName: 'Chris Lee',
      role: null,
      disabled: false,
      createdAt: '2026-10-18T11:00:00Z',
      lastSignInAt: null,
    },
    {
      uid: 'fake-staff-former',
      email: 'former@mednova-hospital.org',
      displayName: 'Sam Okoro',
      role: 'nurse',
      disabled: true,
      createdAt: '2026-08-15T09:10:00Z',
      lastSignInAt: '2026-09-30T17:00:00Z',
    },
  ];
}

let accounts = seedAccounts();

export const fakeAccountsDb = {
  all(): readonly FakeAccount[] {
    return accounts;
  },

  byUid(uid: string): FakeAccount | undefined {
    return accounts.find((account) => account.uid === uid);
  },

  byEmail(email: string): FakeAccount | undefined {
    const wanted = email.trim().toLowerCase();
    return accounts.find((account) => account.email === wanted);
  },

  add(account: FakeAccount): void {
    accounts = [...accounts, account];
  },

  update(uid: string, change: Partial<Omit<FakeAccount, 'uid'>>): FakeAccount | undefined {
    accounts = accounts.map((account) =>
      account.uid === uid ? { ...account, ...change } : account,
    );
    return fakeAccountsDb.byUid(uid);
  },

  reset(): void {
    accounts = seedAccounts();
  },
};

/** The fake ID token for an account. Real Firebase tokens are signed JWTs; these only name the account. */
export function fakeIdToken(uid: string): string {
  return `${TOKEN_PREFIX}${uid}`;
}

/** The account a fake token belongs to, if it's a token at all. */
export function accountFromToken(token: string): FakeAccount | undefined {
  if (!token.startsWith(TOKEN_PREFIX)) return undefined;
  return fakeAccountsDb.byUid(token.slice(TOKEN_PREFIX.length));
}
