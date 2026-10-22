import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { createAuthClient } from '@/app/authClient';
import { createQueryClient } from '@/app/queryClient';
import { config } from '@/config';
import { connectAuthToApi } from '@/features/auth';
import { applyTheme } from '@/lib/theme';

// Before anything renders, so a chosen theme shows from the first frame.
applyTheme();

const FAKE_API_START_TIMEOUT_MS = 5000;

/**
 * Start the fake API before the first request. Development builds only.
 * If it fails or takes too long, log why and carry on: a broken dev tool must
 * never leave a blank screen. API calls then go to VITE_API_BASE_URL.
 */
async function startFakeApi() {
  // import.meta.env.DEV is false in production builds, so Vite drops this whole branch
  // and the fake API never ships.
  if (!import.meta.env.DEV || !config.useFakeApi) return;

  try {
    const { worker } = await import('@/mocks/browser');
    await Promise.race([
      worker.start({ onUnhandledFrame: 'warn' }),
      new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error(`didn't start within ${FAKE_API_START_TIMEOUT_MS / 1000} s`)),
          FAKE_API_START_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    console.error(
      `[MedNova] The fake API ${error instanceof Error ? error.message : 'failed to start'}. ` +
        `API calls will go to ${config.apiBaseUrl} instead.`,
      error,
    );
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('index.html is missing the #root element');

await startFakeApi();

const authClient = await createAuthClient();
connectAuthToApi(authClient);
// A 401 from the Backend means the session is over, wherever it happens.
const queryClient = createQueryClient({
  onUnauthorized: () => void authClient.signOut('session_expired'),
});

createRoot(rootElement).render(
  <StrictMode>
    <App queryClient={queryClient} authClient={authClient} />
  </StrictMode>,
);
