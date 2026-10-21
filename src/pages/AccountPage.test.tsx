import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '../test/render';

describe('AccountPage', () => {
  it('shows which build is running', async () => {
    renderRoute('/account');

    expect(await screen.findByRole('heading', { level: 1, name: 'Account' })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Version' })).toBeInTheDocument();
    expect(screen.getByText(__APP_VERSION__)).toBeInTheDocument();
    expect(screen.getByText(__GIT_COMMIT__)).toBeInTheDocument();
  });
});
