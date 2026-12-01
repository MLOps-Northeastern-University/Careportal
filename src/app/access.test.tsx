import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { fakeVisitsDb } from '@/features/visits/mocks/fakeVisits';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

/*
 * Who can open what. The Backend checks every call, so this is about the portal
 * never showing, or even asking for, data a role shouldn't see. Every page, for
 * every role.
 */

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
/** The page of the visit in progress in the fake data (Helen's, started by the nurse). */
function openVisitPath() {
  for (const patient of fakePatientsDb.all()) {
    const visit = fakeVisitsDb.visits(patient.id).find((v) => v.status === 'in_progress');
    if (visit) return `/patients/${patient.id}/visits/${visit.id}`;
  }
  throw new Error('The fake data has no visit in progress.');
}

const CLINICIAN_PAGES = [
  '/patients',
  '/patients/new',
  '/inbox',
  `/patients/${MARIA}`,
  `/patients/${MARIA}/care-plan`,
  `/patients/${MARIA}/messages`,
  'visit',
];
const ADMIN_PAGES = ['/admin/staff', '/admin/audit', '/admin/monitoring', '/admin/settings'];

const NOT_FOR_ADMINS = 'Patient data is for clinicians';
const NOT_FOR_CLINICIANS = 'This area is for admins';

/** Every request the app sends during a test. */
let requests: Request[] = [];
const record = ({ request }: { request: Request }) => {
  requests.push(request);
};
beforeEach(() => {
  requests = [];
  server.events.on('request:start', record);
});
afterEach(() => {
  server.events.removeListener('request:start', record);
});

const pathOf = (page: string) => (page === 'visit' ? openVisitPath() : page);
const calledStaffApi = () => requests.some((r) => new URL(r.url).pathname.startsWith('/v1/staff'));
const calledAdminApi = () => requests.some((r) => new URL(r.url).pathname.startsWith('/v1/admin'));

/** The page's own heading, once its code and data have loaded. */
async function pageHeading() {
  return screen.findByRole('heading', { level: 1 }, { timeout: 10_000 });
}

describe('Clinicians', () => {
  it.each(['nurse', 'doctor'] as const)(
    '%s: opens every clinical page',
    async (role) => {
      const refused: string[] = [];
      for (const page of CLINICIAN_PAGES) {
        const { unmount } = renderRoute(pathOf(page), { signedInAs: role });
        await pageHeading();
        if (screen.queryByText(NOT_FOR_ADMINS)) refused.push(page);
        unmount();
      }
      expect(refused).toEqual([]);
    },
    60_000,
  );

  it.each(ADMIN_PAGES)("can't open %s, and the portal never asks for admin data", async (page) => {
    renderRoute(page, { signedInAs: 'doctor' });

    expect(await screen.findByText(NOT_FOR_CLINICIANS)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(calledAdminApi()).toBe(false);
  });
});

describe('Admins', () => {
  it.each(CLINICIAN_PAGES)(
    "can't open %s, and the portal never asks for patient data",
    async (page) => {
      renderRoute(pathOf(page), { signedInAs: 'admin' });

      expect(await screen.findByText(NOT_FOR_ADMINS)).toBeInTheDocument();
      expect(screen.queryByText('Maria Alvarez')).not.toBeInTheDocument();
      expect(calledStaffApi()).toBe(false);
    },
  );

  it('opens every admin page', async () => {
    const refused: string[] = [];
    for (const page of ADMIN_PAGES) {
      const { unmount } = renderRoute(page, { signedInAs: 'admin' });
      await pageHeading();
      if (screen.queryByText(NOT_FOR_CLINICIANS)) refused.push(page);
      unmount();
    }
    expect(refused).toEqual([]);
  }, 60_000);

  it('has no patient links in the navigation', async () => {
    renderRoute('/admin/staff', { signedInAs: 'admin' });
    await pageHeading();

    expect(screen.queryByRole('link', { name: 'Patients' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Inbox/ })).not.toBeInTheDocument();
    expect(calledStaffApi()).toBe(false);
  });
});

describe('Signed out', () => {
  it.each([...CLINICIAN_PAGES, ...ADMIN_PAGES, '/account'])(
    '%s goes to sign-in, without a single API call',
    async (page) => {
      const { router } = renderRoute(pathOf(page), { signedInAs: null });

      expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/sign-in');
      // Only the sign-in page's own GET /health ("Monitoring online"): public, and sent with
      // no sign-in at all.
      const health = (r: Request) => new URL(r.url).pathname === '/health';
      expect(requests.filter((r) => !health(r))).toHaveLength(0);
      expect(requests.filter((r) => r.headers.has('Authorization'))).toHaveLength(0);
    },
  );
});

describe('After signing in', () => {
  it.each([
    'https://evil.example/patients',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
  ])('never leaves the portal for %j', async (from) => {
    const { router } = renderRoute(
      { pathname: '/sign-in', state: { from } },
      { signedInAs: 'nurse' },
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'));
  });

  it("goes home rather than back to a page the new account can't use", async () => {
    // A nurse was signed out on a patient's page; an admin signs in on the same computer.
    const { router } = renderRoute(
      { pathname: '/sign-in', state: { from: `/patients/${MARIA}` } },
      { signedInAs: 'admin' },
    );

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/staff'));
    expect(calledStaffApi()).toBe(false);
  });
});
