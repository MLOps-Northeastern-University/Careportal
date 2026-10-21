import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { SignInError, type AuthClient } from './model/authClient';
import { isHospitalEmail } from './model/hospitalEmail';
import type { PortalUser } from './model/session';
import { AuthContext, type Auth } from './useAuth';

function hasRole(user: { role: unknown } | null): user is PortalUser {
  return user !== null && user.role !== null;
}

/** Sign-in state for the whole app, from whichever AuthClient it's given. */
export function AuthProvider({ client, children }: { client: AuthClient; children: ReactNode }) {
  const queryClient = useQueryClient();
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);

  // Signing out drops every patient detail held in memory, whatever the reason.
  useEffect(
    () =>
      client.subscribe(() => {
        if (client.getSnapshot().status === 'signed_out') queryClient.clear();
      }),
    [client, queryClient],
  );

  const auth = useMemo<Auth>(() => {
    const user = hasRole(snapshot.user) ? snapshot.user : null;
    return {
      status: snapshot.status === 'signed_in' && !user ? 'signed_out' : snapshot.status,
      user,
      endedBecause: snapshot.endedBecause,
      demoAccounts: client.demoAccounts,
      async signIn(email, password) {
        // The Backend would refuse a personal address anyway; say why before trying.
        if (!isHospitalEmail(email)) throw new SignInError('not_hospital_account');
        const signedIn = await client.signIn(email.trim(), password);
        if (!hasRole(signedIn)) {
          await client.signOut('signed_out');
          throw new SignInError('no_portal_access');
        }
        return signedIn;
      },
      signOut: (reason = 'signed_out') => client.signOut(reason),
      sendPasswordReset: (email) => client.sendPasswordReset(email.trim()),
    };
  }, [client, snapshot]);

  return <AuthContext value={auth}>{children}</AuthContext>;
}
