/** Set at build time in vite.config.ts. */
declare const __APP_VERSION__: string;
declare const __GIT_COMMIT__: string;

/** Settings read from VITE_* environment variables. See .env.example. */
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_USE_FAKE_API?: string;
  readonly VITE_STAFF_EMAIL_DOMAINS?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_DEV_AUTH?: string;
  readonly VITE_LIVE_REFRESH_MS?: string;
}
