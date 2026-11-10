import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFirebaseAuthClient,
  type FirebaseAuthPort,
  type FirebaseUserLike,
} from './firebaseAuthClient';
import type { AuthClient } from './model/authClient';

/** A Firebase account as the stand-in knows it. */
interface Account {
  uid: string;
  email: string | null;
  displayName?: string | null;
  password?: string;
  role?: unknown;
  provider?: string;
}

const DOCTOR: Account = {
  uid: 'doctor-uid',
  email: 'doctor.test@mednova-hospital.org',
  displayName: 'Dr. Test',
  password: 'right-password',
  role: 'doctor',
  provider: 'password',
};

function firebaseError(code: string) {
  return Object.assign(new Error(`Firebase: (${code}).`), { code });
}

/** Plays Firebase Authentication: accounts, a session, tokens and its errors. */
function fakeFirebase(accounts: Account[] = [DOCTOR]) {
  let listener: ((user: FirebaseUserLike | null) => void) | null = null;
  let current: FirebaseUserLike | null = null;
  const state = {
    signInError: null as string | null,
    claimsError: null as string | null,
    tokenError: null as string | null,
    signOutError: null as string | null,
    resetError: null as string | null,
    resets: [] as string[],
    forcedRefreshes: 0,
  };

  function userFor(account: Account): FirebaseUserLike {
    return {
      uid: account.uid,
      email: account.email,
      displayName: account.displayName ?? null,
      async getIdToken() {
        if (state.tokenError) throw firebaseError(state.tokenError);
        return `token-for-${account.uid}`;
      },
      async getIdTokenResult(forceRefresh) {
        if (forceRefresh) state.forcedRefreshes++;
        if (state.claimsError) throw firebaseError(state.claimsError);
        return {
          claims: account.role === undefined ? {} : { role: account.role },
          signInProvider: account.provider ?? 'password',
        };
      },
    };
  }

  const port: FirebaseAuthPort = {
    onIdTokenChanged(next) {
      listener = next;
      return () => {
        listener = null;
      };
    },
    currentUser: () => current,
    async signInWithEmailAndPassword(email, password) {
      if (state.signInError) throw firebaseError(state.signInError);
      const account = accounts.find((a) => a.email === email);
      if (!account || account.password !== password) {
        throw firebaseError('auth/invalid-credential');
      }
      current = userFor(account);
      listener?.(current);
      return current;
    },
    async signOut() {
      if (state.signOutError) throw firebaseError(state.signOutError);
      current = null;
      listener?.(null);
    },
    async sendPasswordResetEmail(email) {
      if (state.resetError) throw firebaseError(state.resetError);
      state.resets.push(email);
    },
  };

  return {
    port,
    state,
    /** Firebase reports the saved session (or none) once it has loaded. */
    restore(account: Account | null) {
      current = account ? userFor(account) : null;
      listener?.(current);
    },
    /** Firebase ends the session itself: account turned off, sessions revoked. */
    endFromFirebase() {
      current = null;
      listener?.(null);
    },
    /** A token refresh with new claims, e.g. an admin changed the role. */
    refreshWith(account: Account) {
      current = userFor(account);
      listener?.(current);
    },
  };
}

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  consoleError.mockRestore();
});

async function signedInClient(firebase = fakeFirebase()) {
  const client = createFirebaseAuthClient(firebase.port);
  firebase.restore(null);
  await client.signIn(DOCTOR.email!, DOCTOR.password!);
  return { client, firebase };
}

describe('Firebase sign-in: starting up', () => {
  it('is loading until Firebase says whether a session was saved', () => {
    const client = createFirebaseAuthClient(fakeFirebase().port);
    expect(client.getSnapshot()).toEqual({ status: 'loading', user: null, endedBecause: null });
  });

  it('is signed out when no session was saved', () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);

    firebase.restore(null);

    expect(client.getSnapshot()).toEqual({ status: 'signed_out', user: null, endedBecause: null });
  });

  it('picks up a saved session, with the role from the token', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    const changes = vi.fn<() => void>();
    client.subscribe(changes);

    firebase.restore(DOCTOR);
    await settle();

    expect(client.getSnapshot()).toEqual({
      status: 'signed_in',
      user: {
        uid: 'doctor-uid',
        email: 'doctor.test@mednova-hospital.org',
        displayName: 'Dr. Test',
        role: 'doctor',
      },
      endedBecause: null,
    });
    expect(changes).toHaveBeenCalled();
  });

  it("signs out when a saved session's account can't be read", async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.state.claimsError = 'auth/user-token-expired';

    firebase.restore(DOCTOR);
    await settle();

    expect(client.getSnapshot()).toMatchObject({
      status: 'signed_out',
      endedBecause: 'session_expired',
    });
    expect(firebase.port.currentUser()).toBeNull();
  });
});

describe('Firebase sign-in: signing in', () => {
  it('signs in with email and password, forcing one token refresh for a fresh role', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);

    const user = await client.signIn(DOCTOR.email!, DOCTOR.password!);

    expect(user).toEqual({
      uid: 'doctor-uid',
      email: 'doctor.test@mednova-hospital.org',
      displayName: 'Dr. Test',
      role: 'doctor',
    });
    expect(firebase.state.forcedRefreshes).toBe(1);
    expect(client.getSnapshot()).toMatchObject({ status: 'signed_in', user });
  });

  it.each([
    ['auth/invalid-credential', 'wrong_credentials'],
    ['auth/invalid-login-credentials', 'wrong_credentials'],
    ['auth/wrong-password', 'wrong_credentials'],
    ['auth/user-not-found', 'wrong_credentials'],
    ['auth/invalid-email', 'wrong_credentials'],
    ['auth/user-disabled', 'account_disabled'],
    ['auth/too-many-requests', 'too_many_attempts'],
    ['auth/network-request-failed', 'unavailable'],
    ['auth/internal-error', 'unavailable'],
    ['auth/something-new', 'unavailable'],
    ['auth/invalid-api-key', 'not_configured'],
    ['auth/api-key-not-valid.-please-pass-a-valid-api-key.', 'not_configured'],
    ['auth/operation-not-allowed', 'not_configured'],
    ['auth/unauthorized-domain', 'not_configured'],
  ])("turns Firebase's %s into %s", async (firebaseCode, code) => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);
    firebase.state.signInError = firebaseCode;

    await expect(client.signIn(DOCTOR.email!, DOCTOR.password!)).rejects.toMatchObject({ code });
    expect(client.getSnapshot().status).toBe('signed_out');
  });

  it('gives a wrong password and an unknown email the same answer', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);

    const failure = (signIn: Promise<unknown>) =>
      signIn.then(
        () => 'signed in',
        (error: Error) => error.message,
      );

    const wrongPassword = await failure(client.signIn(DOCTOR.email!, 'nope'));
    const unknownEmail = await failure(client.signIn('nobody@mednova-hospital.org', 'nope'));

    expect(wrongPassword).not.toBe('signed in');
    expect(wrongPassword).toBe(unknownEmail);
  });

  it('logs setup problems for whoever runs the portal, but never the password', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);
    firebase.state.signInError = 'auth/invalid-api-key';

    await client.signIn(DOCTOR.email!, 'secret-password').catch(() => {});

    expect(consoleError).toHaveBeenCalledWith(
      '[MedNova] Firebase sign-in failed:',
      'auth/invalid-api-key',
    );
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain('secret-password');
  });

  it("signs straight out again when the new session's account can't be read", async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);
    firebase.state.claimsError = 'auth/network-request-failed';

    await expect(client.signIn(DOCTOR.email!, DOCTOR.password!)).rejects.toMatchObject({
      code: 'unavailable',
    });
    expect(client.getSnapshot().status).toBe('signed_out');
    expect(firebase.port.currentUser()).toBeNull();
  });

  it('uses the email as the name when the account has none', async () => {
    const account = { ...DOCTOR, displayName: '  ' };
    const firebase = fakeFirebase([account]);
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);

    const user = await client.signIn(account.email!, account.password!);

    expect(user.displayName).toBe('doctor.test@mednova-hospital.org');
  });
});

describe('Firebase sign-in: roles', () => {
  async function roleOf(account: Partial<Account>) {
    const full = { ...DOCTOR, ...account };
    const firebase = fakeFirebase([full]);
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);
    return (await client.signIn(full.email!, full.password!)).role;
  }

  it.each(['nurse', 'doctor', 'admin'])('reads the %s role from the custom claim', async (role) => {
    expect(await roleOf({ role })).toBe(role);
  });

  it.each([
    ['no claim', undefined],
    ['an unknown claim', 'superuser'],
    ['a claim that is not text', 7],
  ])('gives no role for %s', async (_case, role) => {
    expect(await roleOf({ role })).toBeNull();
  });

  it('gives no role to a staff claim on a sign-in method staff may not use', async () => {
    // The Backend only accepts email and password for staff
    expect(await roleOf({ provider: 'google.com' })).toBeNull();
    expect(await roleOf({ provider: 'anonymous' })).toBeNull();
  });

  it('gives no role to an account without an email', async () => {
    const account = { ...DOCTOR, email: null };
    const firebase = fakeFirebase([account]);
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(account);
    await settle();

    expect(client.getSnapshot().user?.role).toBeNull();
  });

  it('picks up a role change when the token refreshes', async () => {
    const { client, firebase } = await signedInClient();

    firebase.refreshWith({ ...DOCTOR, role: 'nurse' });
    await settle();

    expect(client.getSnapshot().user?.role).toBe('nurse');
  });

  it("doesn't let a slow, older role lookup overwrite a newer one", async () => {
    const firebase = fakeFirebase();
    const listen = vi.spyOn(firebase.port, 'onIdTokenChanged');
    const client = createFirebaseAuthClient(firebase.port);
    const firebaseSays = listen.mock.calls[0]![0];
    let answerSlowLookup!: () => void;
    const olderToken: FirebaseUserLike = {
      uid: 'doctor-uid',
      email: DOCTOR.email,
      displayName: 'Dr. Test',
      getIdToken: async () => 'older',
      getIdTokenResult: () =>
        new Promise((resolve) => {
          answerSlowLookup = () =>
            resolve({ claims: { role: 'admin' }, signInProvider: 'password' });
        }),
    };

    firebaseSays(olderToken); // its lookup is still running...
    firebase.refreshWith({ ...DOCTOR, role: 'nurse' }); // ...when a newer token arrives
    await settle();
    answerSlowLookup();
    await settle();

    expect(client.getSnapshot().user?.role).toBe('nurse');
  });
});

describe('Firebase sign-in: signing out and sessions ending', () => {
  it.each(['signed_out', 'idle', 'session_expired'] as const)(
    'signs out of Firebase and says why (%s)',
    async (reason) => {
      const { client, firebase } = await signedInClient();

      await client.signOut(reason);

      expect(client.getSnapshot()).toEqual({
        status: 'signed_out',
        user: null,
        endedBecause: reason,
      });
      expect(firebase.port.currentUser()).toBeNull();
    },
  );

  it('shows signed out at once, before Firebase finishes, so the data cache clears first', async () => {
    const { client } = await signedInClient();
    const seen: string[] = [];
    client.subscribe(() => seen.push(client.getSnapshot().status));

    const done = client.signOut('signed_out');
    expect(client.getSnapshot().status).toBe('signed_out');
    await done;

    expect(seen[0]).toBe('signed_out');
  });

  it('stays signed out, and logs it, when Firebase fails to sign out', async () => {
    const { client, firebase } = await signedInClient();
    firebase.state.signOutError = 'auth/network-request-failed';

    await client.signOut('signed_out');

    expect(client.getSnapshot().status).toBe('signed_out');
    expect(consoleError).toHaveBeenCalled();
  });

  it('treats a session Firebase ended itself as expired', async () => {
    const { client, firebase } = await signedInClient();

    firebase.endFromFirebase();

    expect(client.getSnapshot()).toMatchObject({
      status: 'signed_out',
      endedBecause: 'session_expired',
    });
  });

  it('signs in again after signing out, with no reason left over', async () => {
    const { client } = await signedInClient();
    await client.signOut('idle');

    await client.signIn(DOCTOR.email!, DOCTOR.password!);

    expect(client.getSnapshot()).toMatchObject({ status: 'signed_in', endedBecause: null });
  });

  it('stops telling a listener once it unsubscribes', async () => {
    const { client } = await signedInClient();
    const listener = vi.fn<() => void>();
    const stop = client.subscribe(listener);

    stop();
    await client.signOut('signed_out');

    expect(listener).not.toHaveBeenCalled();
  });
});

describe('Firebase sign-in: tokens for API calls', () => {
  it("gives the signed-in user's token", async () => {
    const { client } = await signedInClient();
    await expect(client.getIdToken()).resolves.toBe('token-for-doctor-uid');
  });

  it('gives no token when signed out', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.restore(null);

    await expect(client.getIdToken()).resolves.toBeNull();
  });

  it('gives no token while a saved session is still loading', async () => {
    const firebase = fakeFirebase();
    const client: AuthClient = createFirebaseAuthClient(firebase.port);
    await expect(client.getIdToken()).resolves.toBeNull();
  });

  it.each(['auth/user-token-expired', 'auth/user-disabled', 'auth/invalid-user-token'])(
    'ends the session when the token is refused for good (%s)',
    async (code) => {
      const { client, firebase } = await signedInClient();
      firebase.state.tokenError = code;

      await expect(client.getIdToken()).resolves.toBeNull();
      expect(client.getSnapshot()).toMatchObject({
        status: 'signed_out',
        endedBecause: 'session_expired',
      });
    },
  );

  it('lets the call fail without signing out when there is no network', async () => {
    const { client, firebase } = await signedInClient();
    firebase.state.tokenError = 'auth/network-request-failed';

    await expect(client.getIdToken()).rejects.toMatchObject({
      code: 'auth/network-request-failed',
    });
    expect(client.getSnapshot().status).toBe('signed_in');
  });
});

describe('Firebase sign-in: password reset', () => {
  it('asks Firebase to send the reset email', async () => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);

    await client.sendPasswordReset(DOCTOR.email!);

    expect(firebase.state.resets).toEqual([DOCTOR.email]);
  });

  it.each(['auth/user-not-found', 'auth/invalid-email'])(
    'says nothing for an address Firebase rejects (%s), so accounts cannot be probed',
    async (code) => {
      const firebase = fakeFirebase();
      const client = createFirebaseAuthClient(firebase.port);
      firebase.state.resetError = code;

      await expect(
        client.sendPasswordReset('nobody@mednova-hospital.org'),
      ).resolves.toBeUndefined();
    },
  );

  it.each([
    ['auth/too-many-requests', 'too_many_attempts'],
    ['auth/network-request-failed', 'unavailable'],
  ])('reports %s as %s', async (firebaseCode, code) => {
    const firebase = fakeFirebase();
    const client = createFirebaseAuthClient(firebase.port);
    firebase.state.resetError = firebaseCode;

    await expect(client.sendPasswordReset(DOCTOR.email!)).rejects.toMatchObject({ code });
  });
});
