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
  it('shows who the patient is and where they are in monitoring', async () => {
    renderRoute(`/patients/${MARIA}`);

    expect(await screen.findByRole('article', { name: 'Maria Alvarez' })).toBeInTheDocument();
    expect(screen.getByText("68 F · Parkinson's disease")).toBeInTheDocument();
    // Once, in the header: the overview no longer repeats it while monitoring runs.
    expect(screen.getAllByText('Day 23 of 30 · ends 29 Oct')).toHaveLength(1);
    expect(screen.queryByText('Day 23 of 30')).not.toBeInTheDocument();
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
    expect(dialog.getByRole('combobox', { name: 'Medicine' })).toHaveFocus();
  });

  it('starts from the saved medicines, and saves changes', async () => {
    const { user, dialog } = await openEditor();

    // The saved Levodopa/Carbidopa is the listed medicine; its 100/25 mg isn't a listed strength.
    expect(dialog.getByRole('combobox', { name: 'Medicine' })).toHaveValue('Carbidopa/levodopa');
    expect(dialog.getByRole('combobox', { name: 'Strength' })).toHaveValue('other');
    expect(dialog.getByRole('textbox', { name: 'Dose' })).toHaveValue('100/25 mg');
    expect(
      dialog.getAllByLabelText(/^Dose time \d/).map((input) => (input as HTMLInputElement).value),
    ).toEqual(['07:00', '11:00', '15:00', '19:00']);

    // Three times a day, from the quick choices.
    await user.click(dialog.getByRole('button', { name: '3 times' }));
    expect(
      dialog.getAllByLabelText(/^Dose time \d/).map((input) => (input as HTMLInputElement).value),
    ).toEqual(['08:00', '14:00', '20:00']);

    // A second medicine: a listed one, which starts at its usual strength and times.
    await user.click(dialog.getByRole('button', { name: 'Add medicine' }));
    const second = dialog.getAllByRole('group', { name: /^Medicine 2/ })[0]!;
    await user.selectOptions(
      within(second).getByRole('combobox', { name: 'Medicine' }),
      'Rasagiline',
    );
    await user.selectOptions(within(second).getByRole('combobox', { name: 'Strength' }), '1 mg');
    expect(
      within(second)
        .getAllByLabelText(/^Dose time \d/)
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['08:00']);
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await screen.findByText(/Medicines saved/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const items = within(medicinesSection()).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Carbidopa/levodopa 100/25 mg8 am, 2 pm, 8 pm',
      'Rasagiline 1 mg8 am',
    ]);
  });

  it('adds and removes single times', async () => {
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Remove 7 pm' }));
    await user.click(dialog.getByRole('button', { name: 'Add time' }));
    expect(
      dialog.getAllByLabelText(/^Dose time \d/).map((input) => (input as HTMLInputElement).value),
    ).toEqual(['07:00', '11:00', '15:00', '19:00']); // four hours after 3 pm
  });

  it('points out problems before saving, starting with the first', async () => {
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Add medicine' }));
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    const second = within(dialog.getAllByRole('group', { name: /^Medicine 2/ })[0]!);
    expect(second.getByText('Choose the medicine.')).toBeInTheDocument();
    expect(second.getByText('Add at least one time.')).toBeInTheDocument();
    expect(second.getByRole('combobox', { name: 'Medicine' })).toHaveFocus();
    expect(fakePatientsDb.find(MARIA)?.prescription).toHaveLength(1);
  });

  it('can remove every medicine', async () => {
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Remove Carbidopa/levodopa' }));
    expect(dialog.getByText(/Saving an empty list stops every reminder/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await within(medicinesSection()).findByText(/No medicines yet/)).toBeInTheDocument();
  });

  it("shows the Backend's message when it refuses, and keeps what was entered", async () => {
    server.use(
      http.put(apiUrl('/v1/staff/patients/:patientId/prescription'), () =>
        apiError(403, 'Only clinicians can change medicines.'),
      ),
    );
    const { user, dialog } = await openEditor();

    await user.click(dialog.getByRole('button', { name: 'Save medicines' }));

    expect(await dialog.findByText('Only clinicians can change medicines.')).toBeInTheDocument();
    expect(dialog.getByRole('combobox', { name: 'Medicine' })).toHaveValue('Carbidopa/levodopa');
  });

  it('throws away unsaved changes on cancel', async () => {
    const { user, dialog } = await openEditor();

    await user.selectOptions(dialog.getByRole('combobox', { name: 'Medicine' }), 'Rasagiline');
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Edit medicines' }));

    expect(
      within(await screen.findByRole('dialog')).getByRole('combobox', { name: 'Medicine' }),
    ).toHaveValue('Carbidopa/levodopa');
  });
});
