import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthClient } from '@/features/auth';

const FIREBASE = {
  VITE_FIREBASE_API_KEY: 'test-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'mednova-test.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'mednova-test',
  VITE_FIREBASE_APP_ID: '1:123:web:abc',
};

// Stands in for the Firebase SDK, which would try to reach Google.
const { firebaseClient, createFirebaseClient } = vi.hoisted(() => {
  const client = { getSnapshot: () => ({ status: 'loading' }) } as unknown as AuthClient;
  return {
    firebaseClient: client,
    createFirebaseClient: vi.fn<(settings: unknown) => AuthClient>(() => client),
  };
});
vi.mock('@/features/auth/firebase', () => ({ createFirebaseClient }));

/** The sign-in service a build with these settings would use. */
async function authClientFor(env: {
  DEV: boolean;
  VITE_USE_FAKE_API?: string;
  firebase?: boolean;
}) {
  vi.stubEnv('DEV', env.DEV);
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.mednova.example');
  vi.stubEnv('VITE_USE_FAKE_API', env.VITE_USE_FAKE_API ?? '');
  // Every Firebase setting is set or cleared, so a laptop's .env.local can't change the result
  for (const [name, value] of Object.entries(FIREBASE)) {
    vi.stubEnv(name, env.firebase ? value : '');
  }
  vi.resetModules();
  return (await import('./authClient')).createAuthClient();
}

afterEach(() => {
  vi.unstubAllEnvs();
  createFirebaseClient.mockClear();
});

describe('createAuthClient', () => {
  it('in production, never the fake sign-in: no demo accounts, and every sign-in refused', async () => {
    const client = await authClientFor({ DEV: false, VITE_USE_FAKE_API: 'true' });

    expect(client.demoAccounts).toBeUndefined();
    await expect(client.signIn('nurse@mednova-hospital.org', 'mednova-demo')).rejects.toMatchObject(
      {
        code: 'not_configured',
      },
    );
    await expect(client.sendPasswordReset('nurse@mednova-hospital.org')).rejects.toMatchObject({
      code: 'not_configured',
    });
    expect(client.getSnapshot()).toMatchObject({ status: 'signed_out', user: null });
    await expect(client.getIdToken()).resolves.toBeNull();
  });

  it('in development against a real Backend, not the fake sign-in either', async () => {
    const client = await authClientFor({ DEV: true, VITE_USE_FAKE_API: 'false' });
    expect(client.demoAccounts).toBeUndefined();
  });

  it('in development with the fake API, the demo accounts', async () => {
    const client = await authClientFor({ DEV: true });
    expect(client.demoAccounts?.map((a) => a.email)).toContain('nurse@mednova-hospital.org');
  });

  it('in production with Firebase set up, Firebase, with its settings', async () => {
    const client = await authClientFor({ DEV: false, firebase: true });

    expect(client).toBe(firebaseClient);
    expect(createFirebaseClient).toHaveBeenCalledWith({
      apiKey: 'test-api-key',
      authDomain: 'mednova-test.firebaseapp.com',
      projectId: 'mednova-test',
      appId: '1:123:web:abc',
    });
  });

  it('in development against a real Backend with Firebase set up, Firebase', async () => {
    const client = await authClientFor({ DEV: true, VITE_USE_FAKE_API: 'false', firebase: true });
    expect(client).toBe(firebaseClient);
  });

  it('in development with the fake API, the fake sign-in even if Firebase is set up', async () => {
    const client = await authClientFor({ DEV: true, firebase: true });

    expect(client.demoAccounts).toBeDefined();
    expect(createFirebaseClient).not.toHaveBeenCalled();
  });
});
