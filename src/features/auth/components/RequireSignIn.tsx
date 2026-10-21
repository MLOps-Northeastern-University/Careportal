import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { LoadingState } from '@/components/states/LoadingState';
import { useAuth } from '../useAuth';
import { canUse, type PortalArea } from '../model/session';
import { IdleSignOut } from './IdleSignOut';
import { NoAccess } from './NoAccess';

/** Where the sign-in page sends someone back to afterwards. */
export interface SignInRedirect {
  from?: string;
}

/**
 * Everything behind sign-in. Signed-out visitors go to the sign-in page and
 * come back here after. Hiding screens is for a smooth experience only:
 * the Backend checks every call.
 */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingState label="Checking your sign-in…" />;
  if (!user) {
    const state: SignInRedirect = { from: `${location.pathname}${location.search}` };
    return <Navigate to="/sign-in" replace state={state} />;
  }
  return (
    <>
      {children}
      <IdleSignOut role={user.role} />
    </>
  );
}

/** One area of the portal, for the roles allowed in it. Others get a plain explanation. */
export function RequireArea({ area }: { area: PortalArea }) {
  const { user } = useAuth();
  if (!user || !canUse(user, area)) return <NoAccess area={area} />;
  return <Outlet />;
}
