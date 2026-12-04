import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import type { BackendSchemas } from '@/api/schemas';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';
import { fakePatientsDb, toSummaryRow } from '../mocks/fakeDb';

const patientFixtures = fakePatientsDb.all();
const fixtureNames = patientFixtures.map((p) => p.full_name);

/** The names in the patient list, in order. Waits for the list to load. */
async function patientList() {
  const section = await screen.findByRole('region', { name: /^Patients/ });
  const list = await within(section).findByRole('list', { name: 'Patients, most urgent first' });
  return within(list)
    .getAllByRole('link')
    .map((link) => fixtureNames.find((name) => link.textContent?.includes(name)));
}

describe('PatientList', () => {
  it('shows every patient, most urgent first, with their main flag', async () => {
    renderRoute('/patients');

    expect(screen.getByRole('status', { name: 'Loading patients' })).toBeInTheDocument();
    expect(await patientList()).toEqual([
      'Daniel Okafor',
      'Helen Brooks',
      'Maria Alvarez',
      'Thomas Weber',
      'Ana Lima',
      'Rajesh Iyer',
      'George Mensah',
      'Priya Natarajan',
      'Walter Kim',
    ]);
    expect(screen.getByText('Off time up 1.3 h a day')).toBeInTheDocument();
    expect(screen.getByText('Watch worn 54% this week')).toBeInTheDocument();
    expect(screen.getByText('Enrollment code expired')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Patients \(9\)/ })).toBeInTheDocument();
  });

  it('filters by flag group', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    await patientList();

    await user.click(screen.getByRole('radio', { name: 'Needs review' }));
    expect(await patientList()).toEqual(['Daniel Okafor', 'Helen Brooks', 'Maria Alvarez']);

    await user.click(screen.getByRole('radio', { name: 'Data issues' }));
    expect(await patientList()).toEqual(['Thomas Weber']);
    expect(screen.getByText('1 patient shown')).toBeInTheDocument();
  });

  it('keeps a filter selected when the active one is clicked again', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    await patientList();

    const all = screen.getByRole('radio', { name: 'All' });
    await user.click(all);
    expect(all).toBeChecked();
  });

  it('searches by name', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    await patientList();

    await user.type(screen.getByRole('searchbox', { name: 'Search patients by name' }), 'mar');
    await screen.findByText('1 patient shown');
    expect(await patientList()).toEqual(['Maria Alvarez']);
  });

  it('offers a way out when nothing matches', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    await patientList();

    await user.type(screen.getByRole('searchbox', { name: 'Search patients by name' }), 'nobody');
    expect(await screen.findByText('No patients match')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    expect(screen.getByRole('searchbox', { name: 'Search patients by name' })).toHaveValue('');
    expect(await screen.findByText('9 patients shown')).toBeInTheDocument();
  });

  it('opens a patient and marks them as selected', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/patients');
    await patientList();

    await user.click(screen.getByRole('link', { name: /Maria Alvarez/ }));

    // The patient page loads on first use, so the address changes once it has. It's the
    // biggest page, and with the whole suite running alongside that can take a while.
    await waitFor(
      () => expect(router.state.location.pathname).toBe(`/patients/${patientFixtures[0]?.id}`),
      { timeout: 10_000 },
    );
    // The router has the new address a moment before the screen does.
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Maria Alvarez/ })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );
  });

  it("works with today's Backend, which doesn't send flags, age or sex yet", async () => {
    // Exactly the fields today's Backend sends, nothing proposed.
    const todaysRow = (p: (typeof patientFixtures)[number]): BackendSchemas['PatientSummary'] => {
      const row = toSummaryRow(p);
      return {
        id: row.id,
        full_name: row.full_name,
        conditions: row.conditions,
        status: row.status,
        code_expired: row.code_expired,
        created_at: row.created_at,
        enrolled_at: row.enrolled_at,
      };
    };
    const plain: BackendSchemas['PatientList'] = {
      total: 2,
      patients: patientFixtures.slice(6, 8).map(todaysRow),
    };
    server.use(http.get(apiUrl('/v1/staff/patients'), () => HttpResponse.json(plain)));
    renderRoute('/patients');

    expect(await patientList()).toEqual(['George Mensah', 'Priya Natarajan']);
    expect(screen.getByText('Waiting to enroll')).toBeInTheDocument();
    expect(screen.getByText('Enrollment code expired')).toBeInTheDocument();
    expect(screen.queryByText(/\d+ [FM]$/)).not.toBeInTheDocument();
  });

  it("shows the Backend's message when it refuses, and recovers on retry", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        apiUrl('/v1/staff/patients'),
        () => apiError(403, 'Please sign in with your hospital account.'),
        { once: true },
      ),
    );
    renderRoute('/patients');

    expect(await screen.findByText("Couldn't load patients")).toBeInTheDocument();
    expect(screen.getByText('Please sign in with your hospital account.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await patientList()).toHaveLength(9);
  });

  it('says when there are more patients than one page', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/patients'), () =>
        HttpResponse.json({
          total: 250,
          patients: patientFixtures.slice(0, 2).map((p) => toSummaryRow(p)),
        }),
      ),
    );
    renderRoute('/patients');

    expect(
      await screen.findByText('Showing 2 of 250 patients. Search by name to find others.'),
    ).toBeInTheDocument();
  });

  it('lists archived patients on their own, marked as archived', async () => {
    fakePatientsDb.archive('7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09');
    const user = userEvent.setup();
    renderRoute('/patients');
    expect(await patientList()).not.toContain('Walter Kim');
    expect(screen.getByRole('heading', { name: /Patients \(8\)/ })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Archived' }));
    const list = await screen.findByRole('list', { name: 'Archived patients' });
    const rows = within(list).getAllByRole('link');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Walter Kim');
    expect(within(rows[0] as HTMLElement).getByText('Archived')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'All' }));
    expect(await patientList()).toHaveLength(8);
  });

  it('says when no one is archived', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    await patientList();

    await user.click(screen.getByRole('radio', { name: 'Archived' }));
    expect(await screen.findByText('No archived patients')).toBeInTheDocument();
  });

  it('asks the clinician to pick a patient', async () => {
    renderRoute('/patients');
    expect(await screen.findByText('Select a patient')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Patients' })).toBeInTheDocument();
  });
});
