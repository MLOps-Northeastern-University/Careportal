import type { StaffRole } from '@/features/auth/model/session';
import { apiError } from './http';
import { accountFromToken, type FakeAccount } from './fakeAccounts';

/*
 * The Backend's sign-in checks (app/auth.py, current_staff), for the fake API:
 * a valid token, a hospital email, and a role allowed on the endpoint. Same
 * order, same status codes, same messages.
 */

const HOSPITAL_DOMAIN = '@mednova-hospital.org';
const CLINICIANS: readonly StaffRole[] = ['nurse', 'doctor'];
const ADMINS: readonly StaffRole[] = ['admin'];

function signedInAccount(request: Request): FakeAccount | Response {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  const account = token ? accountFromToken(token) : undefined;
  if (!account || account.disabled) return apiError(401, 'Missing or invalid sign-in.');
  return account;
}

function requireRoles(request: Request, roles: readonly StaffRole[]): FakeAccount | Response {
  const account = signedInAccount(request);
  if (account instanceof Response) return account;
  if (!account.email.endsWith(HOSPITAL_DOMAIN)) {
    return apiError(403, 'Please sign in with your hospital account.');
  }
  if (!account.role || !roles.includes(account.role)) {
    return apiError(403, "This account can't use the care portal.");
  }
  return account;
}

/** For /v1/staff/... endpoints: nurses and doctors. Returns the account, or the error to send. */
export function requireClinician(request: Request): FakeAccount | Response {
  return requireRoles(request, CLINICIANS);
}

/** For what only a doctor may do (app/auth.py, current_doctor), such as deleting a patient for good. */
export function requireDoctor(request: Request): FakeAccount | Response {
  const account = requireClinician(request);
  if (account instanceof Response) return account;
  if (account.role !== 'doctor') return apiError(403, 'Only doctors can do this.');
  return account;
}

/** For /v1/admin/... endpoints: admins only. */
export function requireAdmin(request: Request): FakeAccount | Response {
  const account = requireRoles(request, ADMINS);
  if (account instanceof Response && account.status === 403) {
    return apiError(403, 'Only admins can do this.');
  }
  return account;
}
