import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../test/render';

describe('routes', () => {
  it('sends the home page to the patient list', async () => {
    const { router } = renderRoute('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Patients' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/patients');
  });

  it('opens a patient by ID', async () => {
    renderRoute('/patients/7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' }),
    ).toBeInTheDocument();
  });

  it('shows a not-found page with a way back for unknown addresses', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/no-such-page');

    expect(await screen.findByText('Page not found')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Go to patients' }));
    expect(router.state.location.pathname).toBe('/patients');
  });

  it('marks the current page in the navigation', async () => {
    renderRoute('/account');

    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Account: Nina Patel, Nurse/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Patients' })).not.toHaveAttribute('aria-current');
  });

  it('offers a skip link to the main content', async () => {
    renderRoute('/patients');

    expect(await screen.findByRole('link', { name: 'Skip to main content' })).toHaveAttribute(
      'href',
      '#main',
    );
  });

  it('sets the browser tab title without patient details', async () => {
    renderRoute('/patients/7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01');

    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    expect(document.title).toBe('Patient · MedNova');
  });
});
