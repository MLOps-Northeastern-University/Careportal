import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, type InitialEntry } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Providers } from '@/app/Providers';
import { createQueryClient } from '@/app/queryClient';
import { routes } from '@/app/routes';
import { connectAuthToApi } from '@/features/auth';
import { createFakeAuthClient } from '@/mocks/fakeAuthClient';

/** Demo accounts by role, as the tests name them. */
export const TEST_ACCOUNTS = {
  nurse: 'fake-staff-nurse',
  doctor: 'fake-staff-doctor',
  admin: 'fake-staff-admin',
} as const;

interface RenderOptions {
  /** Who is signed in. Null for nobody. The nurse by default. */
  signedInAs?: keyof typeof TEST_ACCOUNTS | null;
}

/** The same wiring as main.tsx, with the fake sign-in. */
function testProviders({ signedInAs = 'nurse' }: RenderOptions) {
  const authClient = createFakeAuthClient({
    signedInAs: signedInAs === null ? null : TEST_ACCOUNTS[signedInAs],
  });
  connectAuthToApi(authClient);
  const queryClient = createQueryClient({
    onUnauthorized: () => void authClient.signOut('session_expired'),
  });
  return { authClient, queryClient };
}

/** Render the real app at a given URL (or history entry, with state), with a fresh data cache. */
export function renderRoute(path: InitialEntry, options: RenderOptions = {}) {
  const { authClient, queryClient } = testProviders(options);
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <Providers queryClient={queryClient} authClient={authClient}>
      <RouterProvider router={router} />
    </Providers>,
  );
  return { ...view, router, authClient, queryClient };
}

/** Render one component with the app's providers. */
export function renderWithProviders(ui: ReactElement, options: RenderOptions = {}) {
  const { authClient, queryClient } = testProviders(options);
  return render(
    <Providers queryClient={queryClient} authClient={authClient}>
      {ui}
    </Providers>,
  );
}
