import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/render';
import { AppErrorFallback } from './AppErrorFallback';

describe('AppErrorFallback', () => {
  it('explains the crash and offers a way out', async () => {
    const user = userEvent.setup();
    const reset = vi.fn<(...args: unknown[]) => void>();
    renderWithProviders(<AppErrorFallback error={new Error('boom')} resetErrorBoundary={reset} />);

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reset).toHaveBeenCalledOnce();
  });

  it('shows error details in development builds only', () => {
    renderWithProviders(
      <AppErrorFallback
        error={new Error('boom')}
        resetErrorBoundary={vi.fn<(...args: unknown[]) => void>()}
      />,
    );

    // Tests run as a development build.
    expect(screen.getByText('boom')).toBeInTheDocument();
  });
});
