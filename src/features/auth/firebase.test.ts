import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real SDK would reach Google; these record what the portal asks of it.
const sdk = vi.hoisted(() => {
  const auth = { currentUser: null as unknown };
  return {
    auth,
    app: { name: '[DEFAULT]' },
    sessionPersistence: { type: 'SESSION' },
    initializeApp: vi.fn<(settings: unknown) => unknown>(),
    initializeAuth: vi.fn<(app: unknown, options: unknown) => unknown>(),
    onIdTokenChanged: vi.fn<(auth: unknown, listener: unknown) => () => void>(),
    signInWithEmailAndPassword:
      vi.fn<(auth: unknown, email: string, password: string) => Promise<unknown>>(),
    signOut: vi.fn<(auth: unknown) => Promise<void>>(),
    sendPasswordResetEmail: vi.fn<(auth: unknown, email: string) => Promise<void>>(),
  };
});

vi.mock('@firebase/app', () => ({ initializeApp: sdk.initializeApp }));
vi.mock('@firebase/auth', () => ({
  browserSessionPersistence: sdk.sessionPersistence,
  initializeAuth: sdk.initializeAuth,
  onIdTokenChanged: sdk.onIdTokenChanged,
  signInWithEmailAndPassword: sdk.signInWithEmailAndPassword,
  signOut: sdk.signOut,
  sendPasswordResetEmail: sdk.sendPasswordResetEmail,
}));

const { createFirebaseClient } = await import('./firebase');

const SETTINGS = {
  apiKey: 'test-api-key',
  authDomain: 'mednova-test.firebaseapp.com',
  projectId: 'mednova-test',
  appId: '1:123:web:abc',
};

const doctor = {
  uid: 'doctor-uid',
  email: 'doctor.test@mednova-hospital.org',
  displayName: 'Dr. Test',
  getIdToken: async () => 'doctor-token',
  getIdTokenResult: async () => ({ claims: { role: 'doctor' }, signInProvider: 'password' }),
};

let firebaseSays: (user: unknown) => void;

beforeEach(() => {
  vi.clearAllMocks();
  sdk.auth.currentUser = null;
  sdk.initializeApp.mockReturnValue(sdk.app);
  sdk.initializeAuth.mockReturnValue(sdk.auth);
  sdk.onIdTokenChanged.mockImplementation((_auth, listener) => {
    firebaseSays = listener as (user: unknown) => void;
    return () => {};
  });
  sdk.signInWithEmailAndPassword.mockImplementation(async () => {
    sdk.auth.currentUser = doctor;
    return { user: doctor };
  });
  sdk.signOut.mockResolvedValue(undefined);
  sdk.sendPasswordResetEmail.mockResolvedValue(undefined);
});

describe('createFirebaseClient', () => {
  it('starts Firebase with these settings, keeping the sign-in for this tab only', () => {
    createFirebaseClient(SETTINGS);

    expect(sdk.initializeApp).toHaveBeenCalledWith(SETTINGS);
    expect(sdk.initializeAuth).toHaveBeenCalledWith(sdk.app, {
      persistence: sdk.sessionPersistence,
    });
    expect(sdk.onIdTokenChanged).toHaveBeenCalledWith(sdk.auth, expect.any(Function));
  });

  it('signs in with email and password, then gives that user’s token', async () => {
    const client = createFirebaseClient(SETTINGS);
    firebaseSays(null);

    const user = await client.signIn('doctor.test@mednova-hospital.org', 'right-password');

    expect(sdk.signInWithEmailAndPassword).toHaveBeenCalledWith(
      sdk.auth,
      'doctor.test@mednova-hospital.org',
      'right-password',
    );
    expect(user.role).toBe('doctor');
    await expect(client.getIdToken()).resolves.toBe('doctor-token');
  });

  it('signs out of Firebase', async () => {
    const client = createFirebaseClient(SETTINGS);
    firebaseSays(null);
    await client.signIn('doctor.test@mednova-hospital.org', 'right-password');

    await client.signOut('signed_out');

    expect(sdk.signOut).toHaveBeenCalledWith(sdk.auth);
  });

  it('asks Firebase to send a reset email', async () => {
    const client = createFirebaseClient(SETTINGS);

    await client.sendPasswordReset('doctor.test@mednova-hospital.org');

    expect(sdk.sendPasswordResetEmail).toHaveBeenCalledWith(
      sdk.auth,
      'doctor.test@mednova-hospital.org',
    );
  });
});
