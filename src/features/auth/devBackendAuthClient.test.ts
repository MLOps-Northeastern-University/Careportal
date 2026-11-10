import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDevBackendAuthClient } from './devBackendAuthClient';
import { SignInError } from './model/authClient';

const SESSION_KEY = 'mednova.dev-backend-sign-in';

afterEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('createDevBackendAuthClient', () => {
  it('signs in any hospital email, with a role from the email, and sends it as a dev-staff token', async () => {
    const client = createDevBackendAuthClient();
    expect(client.getSnapshot().status).toBe('signed_out');
    expect(await client.getIdToken()).toBeNull();

    const doctor = await client.signIn(' Dr.Rivera@MedNova-Hospital.org ', 'anything');
    expect(doctor).toMatchObject({
      email: 'dr.rivera@mednova-hospital.org',
      role: 'doctor',
      displayName: 'Dr Rivera',
    });
    expect(await client.getIdToken()).toBe('dev-staff:dr.rivera@mednova-hospital.org');

    expect((await client.signIn('nurse.kim@mednova-hospital.org', 'x')).role).toBe('nurse');
    expect((await client.signIn('admin_lee@mednova-hospital.org', 'x')).role).toBe('admin');
  });

  it('refuses an email outside the hospital', async () => {
    const client = createDevBackendAuthClient();
    await expect(client.signIn('someone@gmail.com', 'x')).rejects.toBeInstanceOf(SignInError);
    expect(client.getSnapshot().status).toBe('signed_out');
  });

  it('tells listeners, keeps the session across a reload, and forgets it on sign-out', async () => {
    const client = createDevBackendAuthClient();
    const listener = vi.fn<() => void>();
    const unsubscribe = client.subscribe(listener);
    await client.signIn('dr.rivera@mednova-hospital.org', 'x');
    expect(listener).toHaveBeenCalledTimes(1);

    const reloaded = createDevBackendAuthClient();
    expect(reloaded.getSnapshot()).toMatchObject({ status: 'signed_in', user: { role: 'doctor' } });

    await client.signOut('signed_out');
    expect(client.getSnapshot()).toMatchObject({
      status: 'signed_out',
      user: null,
      endedBecause: 'signed_out',
    });
    expect(sessionStorage.getItem(SESSION_KEY)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    await client.signIn('dr.rivera@mednova-hospital.org', 'x');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('still works when storage is blocked, and has nothing to reset', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const client = createDevBackendAuthClient();
    expect(client.getSnapshot().status).toBe('signed_out');
    await client.signIn('dr.rivera@mednova-hospital.org', 'x');
    expect(client.getSnapshot().status).toBe('signed_in');
    await expect(
      client.sendPasswordReset('dr.rivera@mednova-hospital.org'),
    ).resolves.toBeUndefined();
    expect(client.demoAccounts?.map((a) => a.email)).toEqual([
      'dr.rivera@mednova-hospital.org',
      'nurse.kim@mednova-hospital.org',
    ]);
  });
});
