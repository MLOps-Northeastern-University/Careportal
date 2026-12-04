import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  fakePatientsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

async function openPatient(patientId: string) {
  renderRoute(`/patients/${patientId}`);
  return within(await screen.findByRole('article'));
}

describe('Archiving a patient', () => {
  it('waits until monitoring has ended', async () => {
    const page = await openPatient(MARIA);
    const archive = await page.findByRole('button', { name: 'Archive patient' });
    expect(archive).toBeDisabled();
    expect(archive).toHaveAccessibleDescription('End monitoring first');
  });

  it('archives after a confirmation, and shows the patient as archived', async () => {
    const user = userEvent.setup();
    const page = await openPatient(WALTER);

    await user.click(await page.findByRole('button', { name: 'Archive patient' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/Their records are kept/)).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Archive' }));

    expect(await page.findByText('Archived 21 Oct')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(page.queryByRole('button', { name: 'Archive patient' })).not.toBeInTheDocument();
    expect(fakePatientsDb.find(WALTER)?.archived_at).toBeTruthy();
    expect(fakeAudit.all()).toContainEqual(
      expect.objectContaining({ action: 'patient.archived', patient_id: WALTER }),
    );
  });

  it('says a pending patient’s code stops working', async () => {
    const user = userEvent.setup();
    const page = await openPatient(GEORGE);
    await user.click(await page.findByRole('button', { name: 'Archive patient' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/Their enrollment code stops working/)).toBeInTheDocument();
  });

  it("shows the Backend's message when it refuses, and stays open", async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/archive'), () =>
        apiError(409, 'This patient is already archived.'),
      ),
    );
    const user = userEvent.setup();
    const page = await openPatient(WALTER);
    await user.click(await page.findByRole('button', { name: 'Archive patient' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'Archive' }));

    expect(await dialog.findByText('This patient is already archived.')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });
});

describe('An archived patient', () => {
  beforeEach(() => fakePatientsDb.archive(WALTER, new Date('2026-10-18T10:00:00Z')));

  it('can be restored by a nurse, who has no way to delete them', async () => {
    const user = userEvent.setup();
    const page = await openPatient(WALTER);
    expect(await page.findByText('Archived 18 Oct')).toBeInTheDocument();
    expect(page.queryByRole('button', { name: 'Delete permanently' })).not.toBeInTheDocument();

    await user.click(page.getByRole('button', { name: 'Restore' }));

    await waitFor(() => expect(page.queryByText('Archived 18 Oct')).not.toBeInTheDocument());
    expect(await page.findByRole('button', { name: 'Archive patient' })).toBeEnabled();
    expect(fakePatientsDb.find(WALTER)?.archived_at).toBeNull();
    expect(fakeAudit.all()).toContainEqual(
      expect.objectContaining({ action: 'patient.restored', patient_id: WALTER }),
    );
  });
});
