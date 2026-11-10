import { isHospitalEmail } from './model/hospitalEmail';
import { SignInError, type AuthClient, type AuthSnapshot } from './model/authClient';
import type { SignOutReason, StaffRole, StaffUser } from './model/session';

/*
 * Development only, for a real Backend on a laptop with DEV_AUTH=true, before the
 * team's Firebase project exists. Any hospital email signs in, with any password,
 * and every API call carries "dev-staff:<email>", which that Backend accepts as a
 * care team member (Backend app/auth.py, dev_staff_user). The role comes from the
 * email the same way: nurse.* is a nurse, admin.* an admin, anyone else a doctor.
 * main.tsx loads it only in development with VITE_DEV_AUTH=true, so it never ships.
 */

const SESSION_KEY = 'mednova.dev-backend-sign-in';
const TOKEN_PREFIX = 'dev-staff:';

function roleOf(email: string): StaffRole {
  const local = email.split('@')[0] ?? '';
  if (local.startsWith('nurse')) return 'nurse';
  if (local.startsWith('admin')) return 'admin';
  return 'doctor';
}

function toUser(email: string): StaffUser {
  const local = email.split('@')[0] ?? email;
  return {
    uid: `${TOKEN_PREFIX}${email}`,
    email,
    displayName: local.replace(/[._]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    role: roleOf(email),
  };
}

function readSession(): string | null {
  try {
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSession(email: string | null) {
  try {
    if (email) sessionStorage.setItem(SESSION_KEY, email);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked: the session just won't survive a reload.
  }
}

export function createDevBackendAuthClient(): AuthClient {
  const listeners = new Set<() => void>();
  const saved = readSession();
  let snapshot: AuthSnapshot = {
    status: saved ? 'signed_in' : 'signed_out',
    user: saved ? toUser(saved) : null,
    endedBecause: null,
  };

  const set = (next: AuthSnapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async signIn(email: string) {
      const clean = email.trim().toLowerCase();
      if (!isHospitalEmail(clean)) throw new SignInError('not_hospital_account');
      const user = toUser(clean);
      writeSession(clean);
      set({ status: 'signed_in', user, endedBecause: null });
      return user;
    },
    async signOut(reason: SignOutReason) {
      writeSession(null);
      set({ status: 'signed_out', user: null, endedBecause: reason });
    },
    async sendPasswordReset() {
      // Nothing to reset: any password works here.
    },
    async getIdToken() {
      return snapshot.user ? `${TOKEN_PREFIX}${snapshot.user.email}` : null;
    },
    demoAccounts: [
      {
        email: 'dr.rivera@mednova-hospital.org',
        password: 'any',
        description: 'Doctor (local Backend)',
      },
      {
        email: 'nurse.kim@mednova-hospital.org',
        password: 'any',
        description: 'Nurse (local Backend)',
      },
    ],
  };
}
