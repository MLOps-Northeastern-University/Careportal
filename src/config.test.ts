import { afterEach, describe, expect, it, vi } from 'vitest';

type Env = Partial<
  Record<'VITE_API_BASE_URL' | 'VITE_USE_FAKE_API' | 'VITE_STAFF_EMAIL_DOMAINS', string>
> & {
  DEV?: boolean;
  PROD?: boolean;
};

/** The settings as a build with these environment variables would read them. */
async function configWith({ DEV, PROD, ...env }: Env) {
  if (DEV !== undefined) vi.stubEnv('DEV', DEV);
  if (PROD !== undefined) vi.stubEnv('PROD', PROD);
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import('./config')).config;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('config', () => {
  it("won't start a production build without the Backend's address", async () => {
    await expect(configWith({ DEV: false, PROD: true, VITE_API_BASE_URL: '' })).rejects.toThrow(
      'VITE_API_BASE_URL must be set for production builds.',
    );
  });

  it('never uses the fake API in a production build, whatever the setting', async () => {
    const config = await configWith({
      DEV: false,
      PROD: true,
      VITE_API_BASE_URL: 'https://api.mednova.example',
      VITE_USE_FAKE_API: 'true',
    });

    expect(config.useFakeApi).toBe(false);
    expect(config.apiBaseUrl).toBe('https://api.mednova.example');
  });

  it('uses the fake API in development unless turned off', async () => {
    expect((await configWith({ DEV: true, VITE_USE_FAKE_API: '' })).useFakeApi).toBe(true);
    expect((await configWith({ DEV: true, VITE_USE_FAKE_API: 'false' })).useFakeApi).toBe(false);
  });

  it("drops trailing slashes from the Backend's address", async () => {
    const config = await configWith({ VITE_API_BASE_URL: ' https://api.mednova.example/// ' });
    expect(config.apiBaseUrl).toBe('https://api.mednova.example');
  });

  it('reads the staff email domains, in lower case', async () => {
    const config = await configWith({
      VITE_STAFF_EMAIL_DOMAINS: ' MedNova-Hospital.org, ,clinic.example ',
    });
    expect(config.staffEmailDomains).toEqual(['mednova-hospital.org', 'clinic.example']);
    expect((await configWith({ VITE_STAFF_EMAIL_DOMAINS: '' })).staffEmailDomains).toEqual([
      'mednova-hospital.org',
    ]);
  });
});
