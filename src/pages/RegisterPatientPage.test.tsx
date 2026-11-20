import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

async function openForm() {
  const user = userEvent.setup();
  const view = renderRoute('/patients/new');
  await screen.findByRole('heading', { level: 1, name: 'Register patient' });
  return { user, ...view };
}

async function fillIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Full name'), 'Bahadur Washington');
  await user.type(screen.getByLabelText('Phone'), '+1 555 0199');
  await user.type(screen.getByLabelText('Age'), '67');
  await user.click(screen.getByRole('radio', { name: 'Male' }));
}

describe('RegisterPatientPage', () => {
  it('registers a patient and shows their one-time code to print', async () => {
    const { user } = await openForm();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Register and get code' }));

    const sheet = await screen.findByRole('article', { name: 'Discharge sheet' });
    expect(within(sheet).getByText('Bahadur Washington')).toBeInTheDocument();
    expect(within(sheet).getByText(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)).toBeInTheDocument();
    expect(within(sheet).getByText(/Monitoring lasts 30 days/)).toBeInTheDocument();
    // The app signs patients in with the code alone (AndroidApp CONTRACT_NOTES, D1)
    expect(within(sheet).getByText(/You don't need an account or a password/)).toBeInTheDocument();
    expect(within(sheet).queryByText(/create an account/i)).not.toBeInTheDocument();
    expect(
      within(sheet).getByText(/If you delete it, the code won't work again/),
    ).toBeInTheDocument();
    expect(screen.getByText(/The code is shown only once/)).toBeInTheDocument();

    const saved = fakePatientsDb.all().find((p) => p.full_name === 'Bahadur Washington');
    expect(saved).toMatchObject({ status: 'pending', created_by: 'fake-staff-nurse' });
  });

  it('records the side and DBS when known, and leaves them not known otherwise', async () => {
    const { user } = await openForm();
    await fillIn(user);
    const side = within(screen.getByRole('group', { name: "Side Parkinson's affects more" }));
    const dbs = within(screen.getByRole('group', { name: 'Deep brain stimulation (DBS)' }));
    expect(side.getByRole('radio', { name: 'Not known yet' })).toBeChecked();
    expect(dbs.getByRole('radio', { name: 'Not known yet' })).toBeChecked();

    await user.click(side.getByRole('radio', { name: 'Left' }));
    await user.click(screen.getByRole('button', { name: 'Register and get code' }));
    await screen.findByRole('article', { name: 'Discharge sheet' });

    const saved = fakePatientsDb.all().find((p) => p.full_name === 'Bahadur Washington');
    expect(saved).toMatchObject({ affected_side: 'left', dbs: null });
  });

  it('opens the new patient from the sheet', async () => {
    const { user, router } = await openForm();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Register and get code' }));
    await user.click(await screen.findByRole('link', { name: 'Open patient' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bahadur Washington' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/patients\/[0-9a-f-]{36}$/);
    expect(screen.getAllByText('Waiting to enroll').length).toBeGreaterThan(0);
  });

  it('points out problems before sending, starting with the first', async () => {
    const { user } = await openForm();
    await user.type(screen.getByLabelText('Phone'), 'call me');
    await user.click(screen.getByRole('button', { name: 'Register and get code' }));

    expect(screen.getByText("Enter the patient's full name.")).toBeInTheDocument();
    expect(screen.getByText('Use only digits, spaces, +, - and brackets.')).toBeInTheDocument();
    expect(screen.getByText('Choose one.')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveFocus();
  });

  it("shows the Backend's message if it refuses", async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients'), () =>
        apiError(400, "This API doesn't support parkinsons yet."),
      ),
    );
    const { user } = await openForm();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Register and get code' }));

    expect(await screen.findByText("This API doesn't support parkinsons yet.")).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Bahadur Washington');
  });

  it('goes back to the list on cancel', async () => {
    const { user, router } = await openForm();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'));
  });

  it('is reached from the patient list', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/patients');
    await user.click(await screen.findByRole('link', { name: 'Register patient' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/patients/new'));
  });
});
