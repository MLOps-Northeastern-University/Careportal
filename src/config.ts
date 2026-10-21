/**
 * Runtime settings, read once from VITE_* environment variables (see .env.example).
 * Everything else reads settings from here, never from import.meta.env directly.
 */

const LOCAL_BACKEND = 'http://localhost:8000';

function readApiBaseUrl(): string {
  const value = import.meta.env.VITE_API_BASE_URL?.trim();
  if (value) return value.replace(/\/+$/, '');
  if (import.meta.env.DEV) return LOCAL_BACKEND;
  // Fail loudly rather than silently calling the wrong server.
  throw new Error('VITE_API_BASE_URL must be set for production builds.');
}

/** The Backend's default; keep the two in line (Backend app/config.py, STAFF_EMAIL_DOMAINS). */
const DEFAULT_STAFF_EMAIL_DOMAINS = ['mednova-hospital.org'];

function readStaffEmailDomains(): string[] {
  const value = import.meta.env.VITE_STAFF_EMAIL_DOMAINS?.trim();
  if (!value) return DEFAULT_STAFF_EMAIL_DOMAINS;
  return value
    .split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);
}

export const config = {
  /** The Backend's address, without a trailing slash. */
  apiBaseUrl: readApiBaseUrl(),
  /**
   * Development only: answer API calls with the fake API in src/mocks instead of the Backend.
   * On by default in development, set VITE_USE_FAKE_API=false to use a real Backend.
   * Production builds never include the fake API.
   */
  useFakeApi: import.meta.env.DEV && import.meta.env.VITE_USE_FAKE_API !== 'false',
  /** Email domains staff may sign in with, lower case. */
  staffEmailDomains: readStaffEmailDomains(),
} as const;
