import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

describe('Theme', () => {
  it('follows the system until another theme is chosen, and remembers the choice', async () => {
    const user = userEvent.setup();
    renderRoute('/patients');
    const button = await screen.findByRole('button', { name: /^Theme: match the system/ });
    expect(document.documentElement.dataset.theme).toBeUndefined();

    await user.click(button);
    expect(button).toHaveAccessibleName('Theme: light. Switch to dark.');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('mednova.theme')).toBe('light');

    await user.click(button);
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(button);
    expect(button).toHaveAccessibleName('Theme: match the system. Switch to light.');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('mednova.theme')).toBeNull();
  });

  it('is the same on the sign-in page whatever the theme: no switch, and a light card', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    const heading = await screen.findByRole('heading', { level: 1, name: 'Sign in' });
    expect(screen.queryByRole('button', { name: /^Theme:/ })).not.toBeInTheDocument();
    expect(heading.closest('[data-theme]')).toHaveAttribute('data-theme', 'light');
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

describe('Sidebar', () => {
  it('collapses from its own button, and stays collapsed', async () => {
    const user = userEvent.setup();
    const { unmount } = renderRoute('/patients');

    await user.click(await screen.findByRole('button', { name: 'Collapse sidebar' }));
    expect(localStorage.getItem('mednova.sidebar')).toBe('collapsed');
    unmount();

    renderRoute('/patients');
    await user.click(await screen.findByRole('button', { name: 'Expand sidebar' }));
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument();
  });
});
