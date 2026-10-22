import { afterEach, describe, expect, it, vi } from 'vitest';

/** The sign-in service a build with these settings would use. */
async function authClientFor(env: { DEV: boolean; VITE_USE_FAKE_API?: string }) {
  vi.stubEnv('DEV', env.DEV);
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.mednova.example');
  vi.stubEnv('VITE_USE_FAKE_API', env.VITE_USE_FAKE_API ?? '');
  vi.resetModules();
  return (await import('./authClient')).createAuthClient();
}

afterEach(() => {
  vi.unstubAllEnvs();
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
});
