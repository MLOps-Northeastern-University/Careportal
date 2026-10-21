import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderRoute } from '@/test/render';

const MINUTE = 60_000;

beforeEach(() => {
  // Only the clock is faked, so the fake API's promises still settle.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
});

afterEach(() => {
  vi.useRealTimers();
});

async function idleFor(ms: number) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

describe('Idle sign-out', () => {
  it('warns two minutes before, then signs a clinician out after 15 minutes', async () => {
    renderRoute('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account' });

    await idleFor(12 * MINUTE);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await idleFor(1.5 * MINUTE);
    expect(screen.getByRole('alertdialog', { name: 'Still there?' })).toHaveTextContent('1:30');

    await idleFor(1.5 * MINUTE);
    expect(
      await screen.findByText(/You were signed out after a while without activity/),
    ).toBeInTheDocument();
  });

  it('starts again from any activity before the warning', async () => {
    renderRoute('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account' });

    await idleFor(12 * MINUTE);
    fireEvent.keyDown(window);
    await idleFor(12 * MINUTE);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('keeps the session when asked', async () => {
    renderRoute('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account' });

    await idleFor(14 * MINUTE);
    fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' }));
    await idleFor(10 * MINUTE);

    expect(screen.getByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('gives admins less time: 10 minutes', async () => {
    renderRoute('/account', { signedInAs: 'admin' });
    await screen.findByRole('heading', { level: 1, name: 'Account' });

    await idleFor(10 * MINUTE);

    expect(
      await screen.findByText(/You were signed out after a while without activity/),
    ).toBeInTheDocument();
  });
});
