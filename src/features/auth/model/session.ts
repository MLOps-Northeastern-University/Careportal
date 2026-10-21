/**
 * Who is signed in, and what they may use. Roles are Firebase custom claims,
 * set by an admin. The Backend checks them on every call; the portal only uses
 * them to show the right screens.
 */

export type StaffRole = 'nurse' | 'doctor' | 'admin';

export interface StaffUser {
  uid: string;
  email: string;
  displayName: string;
  /** Null for an account no admin has given a role yet. */
  role: StaffRole | null;
}

/** A signed-in user with a role, the only kind that gets past sign-in. */
export type PortalUser = StaffUser & { role: StaffRole };

/** Why a session ended, so the sign-in page can say so. */
export type SignOutReason = 'signed_out' | 'session_expired' | 'idle';

export const ROLE_LABELS: Record<StaffRole, string> = {
  nurse: 'Nurse',
  doctor: 'Doctor',
  admin: 'Admin',
};

/** The parts of the portal, each for some roles only. */
export type PortalArea = 'patients' | 'admin';

/**
 * Separation of duties: admins manage accounts, models and settings, and see no
 * patient data unless they also hold a clinician role.
 */
const AREA_ROLES: Record<PortalArea, readonly StaffRole[]> = {
  patients: ['nurse', 'doctor'],
  admin: ['admin'],
};

export function canUse(user: Pick<StaffUser, 'role'>, area: PortalArea): boolean {
  return user.role !== null && AREA_ROLES[area].includes(user.role);
}

/** Where someone lands after signing in. */
export function homePath(user: Pick<StaffUser, 'role'>): string {
  return canUse(user, 'patients') ? '/patients' : '/admin/staff';
}

/** Signed out after this long without activity. Shorter for admins, who hold more power. */
export const IDLE_SIGN_OUT_MS: Record<StaffRole, number> = {
  nurse: 15 * 60_000,
  doctor: 15 * 60_000,
  admin: 10 * 60_000,
};

/** How long before an idle sign-out the warning appears. */
export const IDLE_WARNING_MS = 2 * 60_000;
