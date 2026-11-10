import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay } from 'msw';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';
const PRIYA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e08';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

beforeEach(() => {
  // A fixed "now", with the fake patients' dates seeded from it. Only Date is faked,
  // so timers and the fake API's promises run as normal.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  fakePatientsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

/** The open patient, not the list beside it. */
function patientView() {
  return within(screen.getByRole('article'));
}

function medicinesSection() {
  return screen.getByRole('region', { name: 'Medicines' });
}

describe('PatientPage', () => {
  it("shows visits and notes as not available yet while the Backend hasn't built them", async () => {
    // FastAPI's own answer for a route it doesn't have
    server.use(
      http.get(apiUrl('/v1/staff/patients/:patientId/visits'), () => apiError(404, 'Not Found')),
      http.get(apiUrl('/v1/staff/patients/:patientId/notes'), () => apiError(404, 'Not Found')),
    );
    renderRoute(`/patients/${MARIA}`);

    const visits = await screen.findByRole('region', { name: 'Visits' });
    const notes = screen.getByRole('region', { name: 'Notes' });
    expect(await within(visits).findByText('Not available yet')).toBeInTheDocument();
    expect(await within(notes).findByText('Not available yet')).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load visits")).not.toBeInTheDocument();
    expect(screen.queryByText('Not Found')).not.toBeInTheDocument();
    // Nothing invites work that can't be saved
    expect(within(notes).queryByRole('button', { name: 'Sign note' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start visit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Start visit' })).toHaveAttribute(
      'title',
      "Visits aren't available yet",
    );
  });

  it('shows who the patient is and where they are in monitoring', async () => {
    renderRoute(`/patients/${MARIA}`);

    expect(await screen.findByRole('article', { name: 'Maria Alvarez' })).toBeInTheDocument();
    expect(screen.getByText("68 F · Parkinson's disease")).toBeInTheDocument();
    expect(screen.getByText('Day 23 of 30')).toBeInTheDocument();
    expect(screen.getByText('Day 23 of 30 · ends 29 Oct')).toBeInTheDocument();
    expect(screen.getByText('+1 555 0101')).toBeInTheDocument();
    expect(document.title).toBe('Patient · MedNova');
  });

  it('shows a placeholder while the patient loads', async () => {
    server.use(http.get(apiUrl('/v1/staff/patients/:patientId'), () => delay('infinite')));
    renderRoute(`/patients/${MARIA}`);

    expect(await screen.findByRole('status', { name: 'Loading patient' })).toBeInTheDocument();
  });

  it('lists the medicines with their times', async () => {
    renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });

    const item = within(medicinesSection()).getByRole('listitem');
    expect(item).toHaveTextContent('Levodopa/Carbidopa 100/25 mg');
    expect(item).toHaveTextContent('7 am, 11 am, 3 pm, 7 pm');
  });

  it('shows when the enrollment code runs out for someone yet to enroll', async () => {
    renderRoute(`/patients/${GEORGE}`);

    expect(await screen.findByText('Expires 23 Oct, 3:00 pm')).toBeInTheDocument();
    expect(patientView().getByText('Waiting to enroll')).toBeInTheDocument();
    expect(screen.getByText('30 days, from when they enroll')).toBeInTheDocument();
  });

  it('says when their code has expired', async () => {
    renderRoute(`/patients/${PRIYA}`);

    expect(await screen.findByText('Expired 19 Oct, 3:00 pm')).toBeInTheDocument();
    expect(patientView().getByText('Enrollment code expired')).toBeInTheDocument();
    expect(screen.getByText('Expired 19 Oct, 3:00 pm')).toBeInTheDocument();
    expect(within(medicinesSection()).getByText(/No medicines yet/)).toBeInTheDocument();
  });

  it('shows the dates of a finished monitoring period, with no way to change medicines', async () => {
    renderRoute(`/patients/${WALTER}`);

    expect(await screen.findByText('Monitoring ended 1 Sept')).toBeInTheDocument();
    expect(screen.getByText('2 Aug to 1 Sept')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit medicines' })).not.toBeInTheDocument();
  });

  it('says so when there is no such patient', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/patients/00000000-0000-4000-8000-000000000000');

    expect(await screen.findByText('Patient not found')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Back to patients' }));
    expect(router.state.location.pathname).toBe('/patients');
  });

  it('treats an address that is not a patient ID as not found', async () => {
    renderRoute('/patients/not-an-id');
    expect(await screen.findByText('Patient not found')).toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        apiUrl('/v1/staff/patients/:patientId'),
        () => apiError(403, 'Please sign in again.'),
        {
          once: true,
        },
      ),
    );
    renderRoute(`/patients/${MARIA}`);

    expect(await screen.findByText("Couldn't load this patient")).toBeInTheDocument();
    expect(screen.getByText('Please sign in again.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' }),
    ).toBeInTheDocument();
  });
});

describe('Editing medicines', () => {
  async function openEditor() {
    const user = userEvent.setup();
    renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    await user.click(screen.getByRole('button', { name: 'Edit medicines' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit medicines' });
    return { user, dialog: within(dialog) };
  }

  it('starts in the first field, not on a remove button', async () => {
    const { dialog } = await openEditor();
    expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('starts from the saved medicines, and saves changes', async () => {
    const { user, dialog } = await openEditor();

    const times = dialog.getByRole('textbox', { name: 'Times' });
    expect(times).toHaveValue('7 am, 11 am, 3 pm, 7 pm');

    await user.clear(times);
    await user.type(times, '8 am, 14:00, 8 pm');
    await user.click(dialog.getByRole('button', { name: 'Add medicine' }));
    const names = dialog.getAllByRole('textbox', { name: 'Name' });
    await user.type(names[1]!, 'Rasagiline');
    await user.type(dialog.getAllByRole('textbox', { name: 'Dose' })[1]!, '1 mg');
    await user.type(dialog.getAllByRole('textbox', { name: 'Times' })[1]!, '8 am');
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await screen.findByText(/Medicines saved/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const items = within(medicinesSection()).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Levodopa/Carbidopa 100/25 mg8 am, 2 pm, 8 pm',
      'Rasagiline 1 mg8 am',
    ]);
  });

  it('points out problems before saving, starting with the first', async () => {
    const { user, dialog } = await openEditor();

    const times = dialog.getByRole('textbox', { name: 'Times' });
    await user.clear(times);
    await user.type(times, 'after lunch');
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(dialog.getByText(`"after lunch" isn't a time. Use 7 am or 07:00.`)).toBeInTheDocument();
    expect(times).toHaveAttribute('aria-invalid', 'true');
    expect(times).toHaveFocus();
    expect(fakePatientsDb.find(MARIA)?.prescription[0]?.times).toEqual([
      '07:00',
      '11:00',
      '15:00',
      '19:00',
    ]);
  });

  it('can remove every medicine', async () => {
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Remove Levodopa/Carbidopa' }));
    expect(dialog.getByText(/Saving an empty list stops every reminder/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await within(medicinesSection()).findByText(/No medicines yet/)).toBeInTheDocument();
  });

  it("shows the Backend's message when it refuses, and keeps what was typed", async () => {
    server.use(
      http.put(apiUrl('/v1/staff/patients/:patientId/prescription'), () =>
        apiError(403, 'Only clinicians can change medicines.'),
      ),
    );
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await dialog.findByText('Only clinicians can change medicines.')).toBeInTheDocument();
    expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('Levodopa/Carbidopa');
  });

  it('throws away unsaved changes on cancel', async () => {
    const { user, dialog } = await openEditor();

    await user.clear(dialog.getByRole('textbox', { name: 'Name' }));
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Edit medicines' }));

    expect(
      within(await screen.findByRole('dialog')).getByRole('textbox', { name: 'Name' }),
    ).toHaveValue('Levodopa/Carbidopa');
  });
});
