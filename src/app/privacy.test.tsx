import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

/*
 * Patient data stays in memory, for the open session, and nowhere else: not in
 * the browser's storage, the address bar, the tab title or the console, where
 * history, sync, screenshots, extensions and error tools could pick it up.
 */

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
/** The display choices the portal may keep in the browser. Nothing else, ever. */
const PREFERENCE_KEYS = [
  'mednova.theme',
  'mednova.sidebar',
  'mednova.patient-list',
  'mednova.notifications',
  // When the newest check-in seen was answered: a time, nothing about who.
  'mednova.checkInsSeen',
];

/** What identifies a patient: their names (whole and in parts) and phone numbers. */
function patientDetails(): string[] {
  return fakePatientsDb
    .all()
    .flatMap((p) => [p.full_name, ...p.full_name.split(' '), p.phone, p.phone.replace(/\D/g, '')])
    .filter((detail) => detail.length >= 4);
}

function expectNoPatientDetails(text: string, where: string) {
  const lower = text.toLowerCase();
  for (const detail of patientDetails()) {
    expect(lower.includes(detail.toLowerCase()), `${where} holds "${detail}"`).toBe(false);
  }
}

function everythingStored(): string {
  const entries = (storage: Storage) =>
    Array.from({ length: storage.length }, (_, i) => {
      const key = storage.key(i)!;
      return `${key}=${storage.getItem(key)}`;
    });
  return [...entries(localStorage), ...entries(sessionStorage), document.cookie].join('\n');
}

let consoleOutput: string[] = [];
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  consoleOutput = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      consoleOutput.push(
        args.map((arg) => (arg instanceof Error ? arg.stack : String(arg))).join(' '),
      );
    });
  }
});
/** The address of every request sent in this test. */
let requestUrls: string[] = [];
const record = ({ request }: { request: Request }) => {
  requestUrls.push(request.url);
};
beforeEach(() => {
  requestUrls = [];
  server.events.on('request:start', record);
});
afterEach(() => {
  server.events.removeListener('request:start', record);
});

/** A doctor's session touching every kind of patient data: list, overview, check-ins, messages, care plan. */
async function busySession() {
  const user = userEvent.setup();
  const view = renderRoute('/patients', { signedInAs: 'doctor' });
  const addresses: string[] = [];
  const titles: string[] = [];
  const note = () => {
    const { pathname, search, hash } = view.router.state.location;
    addresses.push(`${pathname}${search}${hash}`);
    titles.push(document.title);
  };
  view.router.subscribe(note);

  await user.click(await screen.findByRole('link', { name: /Maria Alvarez/ }));
  await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
  note();
  // Display choices are allowed in storage.
  await user.click(screen.getByRole('button', { name: /^Theme:/ }));

  await user.click(await screen.findByRole('button', { name: /^Notifications/ }));
  const pane = within(await screen.findByRole('dialog'));
  const [firstCheckIn] = await pane.findAllByRole('link');
  if (firstCheckIn) await user.click(firstCheckIn);
  await screen.findByRole('heading', { name: 'Check-ins' });
  note();

  await act(() => view.router.navigate(`/patients/${MARIA}/messages`));
  const box = await screen.findByRole('textbox', { name: 'Message to Maria Alvarez' });
  await user.type(box, 'Maria, please call +1 555 0101 back.');
  await user.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() => expect(box).toHaveValue(''));
  note();

  await act(() => view.router.navigate(`/patients/${MARIA}/care-plan`));
  await screen.findByRole('heading', { level: 1, name: 'Care plan' });
  note();

  return { ...view, user, addresses, titles };
}

describe('Patient data stays in memory', () => {
  it('keeps nothing about patients in browser storage or cookies, only display choices', async () => {
    await busySession();

    expectNoPatientDetails(everythingStored(), 'Browser storage');
    expect(everythingStored()).not.toContain(MARIA);
    for (let i = 0; i < localStorage.length; i++) {
      expect(PREFERENCE_KEYS).toContain(localStorage.key(i));
    }
    expect(localStorage.length).toBeGreaterThan(0);
  }, 30_000);

  it('puts only random IDs in page addresses, and nothing in tab titles', async () => {
    const { addresses, titles } = await busySession();

    expect(addresses.length).toBeGreaterThan(3);
    for (const address of addresses) expectNoPatientDetails(address, `Address ${address}`);
    for (const title of titles) expectNoPatientDetails(title, `Title "${title}"`);
    // Nor in what's sent to the Backend's addresses, which its logs keep.
    for (const url of requestUrls)
      expectNoPatientDetails(decodeURIComponent(url), `Request ${url}`);
  }, 30_000);

  it("keeps a search out of the page's address", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/patients');
    await user.type(
      await screen.findByRole('searchbox', { name: 'Search patients by name' }),
      'Maria',
    );
    await screen.findByRole('link', { name: /Maria Alvarez/ });

    expect(router.state.location.search).toBe('');
    expect(router.state.location.hash).toBe('');
  });

  it('writes nothing about patients to the console, even when calls fail', async () => {
    await busySession();
    server.use(
      http.get(apiUrl('/v1/staff/patients/:patientId'), () =>
        apiError(500, 'Database error for Maria Alvarez'),
      ),
      http.get(apiUrl('/v1/staff/patients'), () => Response.error()),
    );
    renderRoute(`/patients/${MARIA}`, { signedInAs: 'nurse' });
    expect(await screen.findAllByText(/Couldn't load/, {}, { timeout: 10_000 })).not.toHaveLength(
      0,
    );

    for (const line of consoleOutput)
      expectNoPatientDetails(line, `Console "${line.slice(0, 80)}"`);
  }, 40_000);
});

describe('Signing out forgets every patient', () => {
  it.each([
    ['signed out', 'signed_out', 'Sign in'],
    ['idle', 'idle', 'You were signed out after a while without activity'],
    ['session over', 'session_expired', 'Your session ended'],
  ] as const)('%s', async (_, reason, shown) => {
    const { authClient, queryClient, router } = renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    await act(() => authClient.signOut(reason));

    expect((await screen.findAllByText(new RegExp(shown))).length).toBeGreaterThan(0);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
    expectNoPatientDetails(document.body.textContent ?? '', 'The sign-in page');

    // Back to the patient's page, as the browser's back button would.
    await act(() => router.navigate(`/patients/${MARIA}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText('Maria Alvarez')).not.toBeInTheDocument();
  });

  it('forgets them when any call says the session is over', async () => {
    const { queryClient } = renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    server.use(
      http.get(apiUrl('/v1/staff/patients'), () => apiError(401, 'Missing or invalid sign-in.')),
    );

    await act(() => queryClient.refetchQueries());

    expect(
      await screen.findByText('Your session ended. Please sign in again.'),
    ).toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(screen.queryByText('Maria Alvarez')).not.toBeInTheDocument();
  });
});
