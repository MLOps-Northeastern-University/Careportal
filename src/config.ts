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

const DEFAULT_LIVE_REFRESH_MS = 60_000;

function readLiveRefreshMs(): number {
  const value = Number(import.meta.env.VITE_LIVE_REFRESH_MS);
  return Number.isFinite(value) && value >= 2000 ? value : DEFAULT_LIVE_REFRESH_MS;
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
  /**
   * Development only, with a real Backend (VITE_USE_FAKE_API=false) that has DEV_AUTH=true:
   * sign in with any hospital email instead of Firebase. Production builds never include it.
   */
  devAuth: import.meta.env.DEV && import.meta.env.VITE_DEV_AUTH === 'true',
  /**
   * How often screens showing live patient data (messages, monitoring) ask the Backend
   * again, in milliseconds. VITE_LIVE_REFRESH_MS, at least 2 s; one minute by default.
   */
  liveRefreshMs: readLiveRefreshMs(),
} as const;
