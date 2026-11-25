/**
 * Sign-in and who may see what. Code outside the feature imports from here only,
 * except app/authClient.ts, which loads ./firebase on demand so the SDK isn't in every build.
 */
export { AuthProvider } from './AuthProvider';
export { connectAuthToApi } from './connectAuthToApi';
export { HomeRedirect } from './components/HomeRedirect';
export { useAuth, useSignedInUser, type Auth } from './useAuth';
export { RequireArea, RequireSignIn, type SignInRedirect } from './components/RequireSignIn';
export { createUnavailableAuthClient } from './unavailableAuthClient';
export { isHospitalEmail } from './model/hospitalEmail';
export { returnPath } from './model/returnPath';
export {
  SIGN_IN_MESSAGES,
  SignInError,
  type AuthClient,
  type AuthSnapshot,
  type DemoAccount,
} from './model/authClient';
export {
  canUse,
  homePath,
  ROLE_LABELS,
  type PortalArea,
  type PortalUser,
  type SignOutReason,
  type StaffRole,
  type StaffUser,
} from './model/session';
