import { canUse, homePath, type PortalArea, type StaffUser } from './session';

/** The area each top-level path belongs to. Paths not listed are open to every role. */
const AREA_OF_PATH: Record<string, PortalArea> = {
  patients: 'patients',
  inbox: 'patients',
  admin: 'admin',
};

/**
 * Where to go after signing in: back to the page that asked for sign-in, if it's
 * one of the portal's own pages this user may use, otherwise their start page.
 * The page comes from the browser's history, which a script or another site can
 * set, so anything that isn't a plain path on this site (`https://…`, `//host`,
 * `/\host`, `javascript:…`) is never followed.
 */
export function returnPath(from: unknown, user: Pick<StaffUser, 'role'>): string {
  if (typeof from !== 'string' || !isOwnPath(from)) return homePath(user);
  const area = AREA_OF_PATH[from.split(/[/?#]/)[1] ?? ''];
  if (area && !canUse(user, area)) return homePath(user);
  return from;
}

function isOwnPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//')) return false;
  // Backslashes and control characters: browsers swap or strip them, which can turn
  // a path into a host ("/\host", "/<tab>/host").
  if ([...path].some((char) => char === '\\' || char.charCodeAt(0) < 0x20 || char === '\x7f')) {
    return false;
  }
  // Back to sign-in would loop.
  return !/^\/sign-in(?:[/?#]|$)/.test(path);
}
