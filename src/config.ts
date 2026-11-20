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

/** The Firebase web app's settings, from the Firebase console. Not secret: they ship in the page. */
export interface FirebaseSettings {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/**
 * Null when none are set: the portal then has no sign-in service and says so.
 * Some set but not all is a mistake in the settings, so fail loudly rather than
 * start a sign-in that can't work.
 */
function readFirebaseSettings(): FirebaseSettings | null {
  // Each variable is read by its full name, so Vite can put the value in at build time.
  const settings: FirebaseSettings = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
  };
  const variables: Record<keyof FirebaseSettings, string> = {
    apiKey: 'VITE_FIREBASE_API_KEY',
    authDomain: 'VITE_FIREBASE_AUTH_DOMAIN',
    projectId: 'VITE_FIREBASE_PROJECT_ID',
    appId: 'VITE_FIREBASE_APP_ID',
  };
  const missing = (Object.keys(settings) as (keyof FirebaseSettings)[]).filter(
    (key) => !settings[key],
  );
  if (missing.length === 4) return null;
  if (missing.length > 0) {
    const names = missing.map((key) => variables[key]).join(', ');
    throw new Error(`Firebase sign-in is half set up: ${names} must be set too.`);
  }
  return settings;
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
  /** Staff sign-in through Firebase. Null when this build has no sign-in service set up. */
  firebase: readFirebaseSettings(),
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
