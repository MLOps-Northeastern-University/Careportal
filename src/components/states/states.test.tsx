import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NotAvailableError } from '@/api/errors';
import { renderWithProviders } from '../../test/render';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

describe('LoadingState', () => {
  it('announces loading to screen readers', () => {
    renderWithProviders(<LoadingState label="Loading patients…" />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading patients…');
  });
});

describe('EmptyState', () => {
  it('shows the title, description and action', () => {
    renderWithProviders(
      <EmptyState title="No patients yet" description="Add one" action={<button>Add</button>} />,
    );

    expect(screen.getByText('No patients yet')).toBeInTheDocument();
    expect(screen.getByText('Add one')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });

  it('shows the empty dose ring only when nothing has been recorded yet', () => {
    const { container, rerender } = renderWithProviders(
      <EmptyState nothingYet title="No messages yet" />,
    );
    expect(container.querySelector('[data-slot="empty-icon"] svg')).toBeInTheDocument();

    rerender(<EmptyState title="Patient not found" />);
    expect(container.querySelector('[data-slot="empty-icon"]')).not.toBeInTheDocument();
  });
});

describe('ErrorState', () => {
  it('shows a default message', () => {
    renderWithProviders(<ErrorState />);

    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('calls onRetry when the user tries again', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn<() => void>();
    renderWithProviders(<ErrorState onRetry={onRetry} />);

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('hides the retry button when there is nothing to retry', () => {
    renderWithProviders(<ErrorState />);

    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it("words the message from the error it's given", () => {
    renderWithProviders(
      <ErrorState
        title="Couldn't load visits"
        error={new ApiError(404, 'No patient with this ID.')}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('No patient with this ID.');
  });

  it("shows a feature the Backend hasn't built as not available yet, with nothing to retry", () => {
    const onRetry = vi.fn<() => void>();
    renderWithProviders(
      <ErrorState
        title="Couldn't load visits"
        error={new NotAvailableError(404)}
        onRetry={onRetry}
      />,
    );

    const panel = screen.getByRole('alert');
    expect(panel).toHaveTextContent('Not available yet');
    expect(panel).not.toHaveTextContent("Couldn't load visits");
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
