import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderWithProviders, type TEST_ACCOUNTS } from '@/test/render';
import { fakePatientsDb } from '../mocks/fakeDb';
import { ArchivedBanner } from './ArchivedBanner';

const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';
const NOW = new Date('2026-10-21T15:00:00Z');
const walter = {
  id: WALTER,
  fullName: 'Walter Kim',
  archivedAt: new Date('2026-10-18T10:00:00Z'),
};

beforeEach(() => {
  fakePatientsDb.archive(WALTER);
});

/**
 * The banner on its own, at a patient's address, with the patient list to go back to.
 */
function renderBanner(signedInAs: keyof typeof TEST_ACCOUNTS) {
  const router = createMemoryRouter(
    [
      { path: '/patients/:patientId', element: <ArchivedBanner patient={walter} now={NOW} /> },
      { path: '/patients', element: <p>The patient list</p> },
    ],
    { initialEntries: [`/patients/${WALTER}`] },
  );
  renderWithProviders(<RouterProvider router={router} />, { signedInAs });
  return router;
}

async function openDeleteDialog() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Delete permanently' }));
  const dialog = within(await screen.findByRole('alertdialog'));
  return { user, dialog, input: dialog.getByLabelText('Type their full name to confirm') };
}

describe('Deleting a patient for good', () => {
  it('is for doctors only; nurses can restore', async () => {
    renderBanner('nurse');
    expect(await screen.findByRole('button', { name: 'Restore' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete permanently' })).not.toBeInTheDocument();
  });

  it('offers doctors both the delete and the restore', async () => {
    renderBanner('doctor');
    expect(await screen.findByRole('button', { name: 'Delete permanently' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument();
  });

  it('warns it cannot be undone, and waits for the full name', async () => {
    renderBanner('doctor');
    const { user, dialog, input } = await openDeleteDialog();
    expect(dialog.getByText(/It can't be undone/)).toBeInTheDocument();
    const confirm = dialog.getByRole('button', { name: 'Delete permanently' });
    expect(confirm).toBeDisabled();

    await user.type(input, 'Walter');
    expect(confirm).toBeDisabled();
    await user.type(input, ' kim ');
    expect(confirm).toBeEnabled();
  });

  it('deletes them and goes back to the patient list', async () => {
    const router = renderBanner('doctor');
    const { user, dialog, input } = await openDeleteDialog();
    await user.type(input, 'WALTER KIM');
    await user.click(dialog.getByRole('button', { name: 'Delete permanently' }));

    expect(await screen.findByText('The patient list')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/patients');
    expect(fakePatientsDb.find(WALTER)).toBeUndefined();
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'patient.deleted', patient_id: WALTER });
  });

  it("shows the Backend's message when it refuses", async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/delete'), () =>
        apiError(409, 'Archive this patient before deleting them.'),
      ),
    );
    const router = renderBanner('doctor');
    const { user, dialog, input } = await openDeleteDialog();
    await user.type(input, 'Walter Kim');
    await user.click(dialog.getByRole('button', { name: 'Delete permanently' }));

    expect(
      await dialog.findByText('Archive this patient before deleting them.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(fakePatientsDb.find(WALTER)).toBeDefined());
    expect(router.state.location.pathname).toBe(`/patients/${WALTER}`);
  });
});
