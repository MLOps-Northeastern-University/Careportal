import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

describe('Theme', () => {
  it('follows the system until a theme is chosen, and remembers the choice', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    const theme = within(await screen.findByRole('radiogroup', { name: 'Theme' }));

    expect(theme.getByRole('radio', { name: 'Match the system' })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBeUndefined();

    await user.click(theme.getByRole('radio', { name: 'Dark theme' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('mednova.theme')).toBe('dark');

    await user.click(theme.getByRole('radio', { name: 'Light theme' }));
    expect(document.documentElement.dataset.theme).toBe('light');

    await user.click(theme.getByRole('radio', { name: 'Match the system' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('mednova.theme')).toBeNull();
  });

  it('can be chosen before signing in', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    expect(await screen.findByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument();
  });
});

describe('Patient list beside a patient', () => {
  it('folds away to give the patient more room, and stays folded', async () => {
    const user = userEvent.setup();
    const { unmount } = renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });

    await user.click(screen.getByRole('button', { name: 'Hide patient list' }));
    expect(screen.queryByRole('region', { name: /^Patients/ })).not.toBeInTheDocument();
    expect(localStorage.getItem('mednova.patient-list')).toBe('hidden');
    unmount();

    renderRoute(`/patients/${MARIA}`);
    await user.click(await screen.findByRole('button', { name: 'Show patient list' }));
    expect(screen.getByRole('region', { name: /^Patients/ })).toBeVisible();
  });

  it("can't be folded with no patient open: it's the whole page then", async () => {
    renderRoute('/patients');
    await screen.findByRole('region', { name: /^Patients/ });
    expect(screen.queryByRole('button', { name: 'Hide patient list' })).not.toBeInTheDocument();
  });

  it('shows how many patients each filter has', async () => {
    renderRoute('/patients');
    const chip = await screen.findByRole('radio', { name: 'Needs review' });
    await waitFor(() => expect(chip).toHaveTextContent('Needs review3'));
  });
});
