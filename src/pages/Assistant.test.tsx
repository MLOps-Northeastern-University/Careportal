import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { fakeVisitsDb } from '@/features/visits/mocks/fakeVisits';
import { fakeAudit } from '@/mocks/fakeAudit';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';

// The answers name dates ("19 Oct"), and the fake data is dated from now: fix the clock,
// then seed the data from it.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  fakePatientsDb.reset();
  fakeVisitsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Opens the pane from the top bar. In tests the screen is narrow, so it slides over. */
async function openAssistant(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Assistant' }));
  return within(await screen.findByRole('dialog'));
}

describe('The assistant', () => {
  it('answers about the open patient, with sources to check', async () => {
    const user = userEvent.setup();
    renderRoute(`/patients/${MARIA}`, { signedInAs: 'doctor' });
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    const pane = await openAssistant(user);
    expect(await pane.findByText('About Maria Alvarez')).toBeInTheDocument();

    await user.click(pane.getByRole('button', { name: 'What changed since the last visit?' }));

    const log = within(pane.getByRole('log', { name: 'Conversation about Maria Alvarez' }));
    expect(await log.findByText(/MDS-UPDRS Part III was 32, from 24/)).toBeInTheDocument();
    expect(log.getByRole('link', { name: /Visit, 19 Oct/ })).toHaveAttribute(
      'href',
      `/patients/${MARIA}#visits`,
    );
    // Who asked about whom, never the question.
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'assistant.asked', patient_id: MARIA });
    expect(JSON.stringify(fakeAudit.all()[0])).not.toContain('changed');
  });

  it('takes a typed question; Enter sends it', async () => {
    const user = userEvent.setup();
    renderRoute(`/patients/${MARIA}`, { signedInAs: 'nurse' });
    const pane = await openAssistant(user);
    await user.type(await pane.findByLabelText('Ask about Maria Alvarez'), 'Any falls?{Enter}');

    expect(await pane.findByText(/One fall reported at the visit on 19 Oct/)).toBeInTheDocument();
    expect(pane.getByText('Any falls?')).toBeInTheDocument();
    expect(pane.getByLabelText('Ask about Maria Alvarez')).toHaveValue('');
  });

  it('starts again for each patient: nothing carries over', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/patients/${MARIA}`, { signedInAs: 'doctor' });
    const pane = await openAssistant(user);
    await user.click(
      await pane.findByRole('button', { name: 'Any falls or blood pressure problems?' }),
    );
    await pane.findByText(/One fall reported/);

    await router.navigate(`/patients/${DANIEL}`);
    expect(await pane.findByText('About Daniel Okafor')).toBeInTheDocument();
    expect(pane.queryByText(/One fall reported/)).not.toBeInTheDocument();
    expect(pane.getByRole('list', { name: 'Suggested questions' })).toBeInTheDocument();
  });

  it('asks for a patient when none is open, and stays open until closed', async () => {
    const user = userEvent.setup();
    renderRoute('/inbox', { signedInAs: 'doctor' });
    const pane = await openAssistant(user);
    expect(pane.getByText('Open a patient to ask about them')).toBeInTheDocument();
    expect(localStorage.getItem('mednova.assistant')).toBe('open');

    await user.click(pane.getByRole('button', { name: 'Close the assistant' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it("isn't there for admins, who see no patient data", async () => {
    renderRoute('/admin/staff', { signedInAs: 'admin' });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Assistant' })).not.toBeInTheDocument();
  });
});
