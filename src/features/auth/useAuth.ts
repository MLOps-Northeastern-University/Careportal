import { createContext, useContext } from 'react';
import type { DemoAccount } from './model/authClient';
import type { PortalUser, SignOutReason } from './model/session';

export interface Auth {
  status: 'loading' | 'signed_in' | 'signed_out';
  /** Only accounts with a portal role count as signed in. */
  user: PortalUser | null;
  endedBecause: SignOutReason | null;
  demoAccounts?: readonly DemoAccount[];
  /** Throws SignInError with a message to show. */
  signIn(email: string, password: string): Promise<PortalUser>;
  signOut(reason?: SignOutReason): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>.');
  return auth;
}

/** The signed-in user, for screens behind sign-in, where there always is one. */
export function useSignedInUser(): PortalUser {
  const { user } = useAuth();
  if (!user) throw new Error('useSignedInUser is only for screens behind <RequireSignIn>.');
  return user;
}
