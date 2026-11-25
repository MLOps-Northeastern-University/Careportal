import { Navigate } from 'react-router';
import { homePath } from '../model/session';
import { useSignedInUser } from '../useAuth';

/** The start page depends on the role: clinicians see patients, admins the admin area. */
export function HomeRedirect() {
  return <Navigate to={homePath(useSignedInUser())} replace />;
}
