import { initializeApp } from '@firebase/app';
import {
  browserSessionPersistence,
  initializeAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from '@firebase/auth';
import type { FirebaseSettings } from '@/config';
import { createFirebaseAuthClient } from './firebaseAuthClient';
import type { AuthClient } from './model/authClient';

/**
 * The portal's sign-in through the Firebase web SDK. Loaded only when Firebase is set up
 * (app/authClient.ts), so builds without it don't carry the SDK.
 */
export function createFirebaseClient(settings: FirebaseSettings): AuthClient {
  const app = initializeApp(settings);
  // Session persistence: the sign-in lasts only while the tab is open (ARCHITECTURE.md).
  // No popup or redirect sign-in, so their code isn't loaded.
  const auth = initializeAuth(app, { persistence: browserSessionPersistence });

  return createFirebaseAuthClient({
    onIdTokenChanged: (listener) => onIdTokenChanged(auth, listener),
    currentUser: () => auth.currentUser,
    signInWithEmailAndPassword: async (email, password) =>
      (await signInWithEmailAndPassword(auth, email, password)).user,
    signOut: () => signOut(auth),
    sendPasswordResetEmail: (email) => sendPasswordResetEmail(auth, email),
  });
}
