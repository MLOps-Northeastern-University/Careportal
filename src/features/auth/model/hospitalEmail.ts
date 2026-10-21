import { config } from '@/config';

/**
 * The Backend only lets staff in with a hospital email (STAFF_EMAIL_DOMAINS in its
 * app/config.py). The portal checks the same before signing in, so a personal
 * address gets a clear message instead of a sign-in that the API then refuses.
 */
export function isHospitalEmail(email: string): boolean {
  const at = email.lastIndexOf('@');
  if (at < 1) return false;
  const domain = email
    .slice(at + 1)
    .trim()
    .toLowerCase();
  return config.staffEmailDomains.includes(domain);
}
