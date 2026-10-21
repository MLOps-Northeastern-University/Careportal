import { act, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../test/render';
import { OfflineBanner } from './OfflineBanner';

function setOnline(online: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? 'online' : 'offline'));
  });
}

describe('OfflineBanner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stays hidden while online', () => {
    renderWithProviders(<OfflineBanner />);

    expect(screen.queryByText("You're offline")).not.toBeInTheDocument();
  });

  it('appears when the connection drops and goes away when it returns', () => {
    renderWithProviders(<OfflineBanner />);

    setOnline(false);
    expect(screen.getByText("You're offline")).toBeInTheDocument();

    setOnline(true);
    expect(screen.queryByText("You're offline")).not.toBeInTheDocument();
  });
});
