import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAnsweredCheckIns } from '@/features/checkIns/mocks/handlers';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const NOW = new Date('2026-10-21T15:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  fakePatientsDb.reset();
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

function mariasNewest() {
  const checkIn = fakeAnsweredCheckIns(NOW).find((c) => c.patient_id === MARIA);
  if (!checkIn) throw new Error('Maria has no check-ins in the fake data');
  return checkIn;
}

describe('Check-ins', () => {
  it('shows the new ones in the notifications, and opens one on the patient page', async () => {
    const user = userEvent.setup();
    const view = renderRoute('/patients', { signedInAs: 'doctor' });
    const bell = await screen.findByRole('button', { name: /^Notifications \d+\+? new$/ });

    await user.click(bell);
    const pane = within(await screen.findByRole('dialog'));
    const newest = mariasNewest();
    const links = await pane.findAllByRole('link', { name: /Maria Alvarez/ });
    expect(links[0]).toHaveAttribute('href', `/patients/${MARIA}?checkIn=${newest.id}#check-ins`);
    await user.click(links[0] as HTMLElement);

    expect(view.router.state.location.search).toBe(`?checkIn=${newest.id}`);
    const opened = await screen.findByRole('button', { expanded: true });
    const detail = within(opened.closest('li') as HTMLElement);
    expect(detail.getByText('Did you fall in that hour?')).toBeInTheDocument();
    expect(detail.getByText('The watch, that hour')).toBeInTheDocument();
    // The timeline opens on the 3 hours around it.
    const timeline = within(await screen.findByRole('region', { name: 'Symptom timeline' }));
    expect(await timeline.findByRole('radio', { name: '3 h' })).toBeChecked();
  });

  it('lists the patient’s own, and opens and closes one in place', async () => {
    const user = userEvent.setup();
    const view = renderRoute(`/patients/${MARIA}`, { signedInAs: 'doctor' });
    const section = within(await screen.findByRole('region', { name: 'Check-ins' }));
    const rows = await section.findAllByRole('button', { expanded: false });
    expect(rows.length).toBeGreaterThan(0);

    await user.click(rows[0] as HTMLElement);
    expect(rows[0]).toHaveAttribute('aria-expanded', 'true');
    expect(view.router.state.location.search).toMatch(/^\?checkIn=/);
    await user.click(rows[0] as HTMLElement);
    expect(rows[0]).toHaveAttribute('aria-expanded', 'false');
    await act(async () => {});
    expect(view.router.state.location.search).toBe('');
  });
});
