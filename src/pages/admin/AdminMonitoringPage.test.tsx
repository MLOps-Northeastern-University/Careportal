import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

async function openMonitoring(path = '/admin/monitoring') {
  const user = userEvent.setup();
  const view = renderRoute(path, { signedInAs: 'admin' });
  expect(await screen.findByRole('heading', { level: 1, name: 'Monitoring' })).toBeInTheDocument();
  return { user, ...view };
}

describe('Monitoring', () => {
  it('opens on the status strip and the overview, with the open alerts counted in the sidebar', async () => {
    await openMonitoring();
    const status = await screen.findByRole('list', { name: 'Service status' });
    expect(within(status).getByText('Serving v1')).toBeInTheDocument();
    expect(within(status).getByText('2 of 3 nights')).toBeInTheDocument();
    expect(within(status).getByText('2 open')).toBeInTheDocument();
    expect(await screen.findByText('Agreement with check-ins')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    expect(
      await screen.findByText(
        (_, el) =>
          el?.getAttribute('data-sidebar') === 'menu-badge' && el.textContent === '2 open alerts',
      ),
    ).toBeInTheDocument();
  });

  it('keeps clinicians out', async () => {
    renderRoute('/admin/monitoring');
    expect(await screen.findByText('This area is for admins')).toBeInTheDocument();
  });

  it('moves between tabs with the keyboard, and keeps the tab in the address', async () => {
    const { user, router } = await openMonitoring();
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Model' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Model' })).toHaveFocus();
    expect(router.state.location.search).toBe('?tab=model');
    expect(await screen.findByText('How the model agrees with patients')).toBeInTheDocument();
    await user.keyboard('{End}');
    expect(router.state.location.search).toBe('?tab=phone');
  });

  it('shows the model by group, and the confusion matrix from the check-ins', async () => {
    const { user } = await openMonitoring('/admin/monitoring?tab=model');
    await user.click(await screen.findByRole('radio', { name: 'By age' }));
    expect((await screen.findAllByText('65 and over')).length).toBeGreaterThan(0);
    const matrix = screen.getByRole('table', { name: /Confusion matrix/ });
    expect(within(matrix).getAllByText('agree')).toHaveLength(2);
  });

  it('acknowledges an open alert, which stays open and is audited', async () => {
    const before = fakeAudit.all().length;
    const { user } = await openMonitoring('/admin/monitoring?tab=alerts');
    const list = await screen.findByRole('list', { name: 'System alerts' });
    await user.click(
      within(list).getByRole('button', { name: 'Acknowledge: psi_p_off over 0.25 for 2 nights' }),
    );
    await waitFor(() =>
      expect(within(list).getAllByText('Acknowledged').length).toBeGreaterThan(0),
    );
    expect(fakeAudit.all()[0]?.action).toBe('system_alert.acknowledged');
    expect(fakeAudit.all().length).toBe(before + 1);
    await user.click(screen.getByRole('radio', { name: 'CI' }));
    expect(within(list).queryByText('psi_p_off over 0.25 for 2 nights')).not.toBeInTheDocument();
    expect(within(list).getByText('Model run: a candidate failed its gates')).toBeInTheDocument();
  });

  it('lists every release with its test results and bias check', async () => {
    await openMonitoring('/admin/monitoring?tab=releases');
    const table = await screen.findByRole('table', { name: 'Model versions in the registry' });
    const v1 = within(table).getByRole('row', { name: /parkinsons-risk-v1/ });
    expect(within(v1).getByText('Live')).toBeInTheDocument();
    expect(within(v1).getByText('0.574')).toBeInTheDocument();
    expect(within(v1).getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('Serving')).toBeInTheDocument();
  });

  it('shows the retraining rule against the last nights, and the drift reports', async () => {
    await openMonitoring('/admin/monitoring?tab=drift');
    const nights = await screen.findByRole('list', { name: 'The last nights' });
    expect(within(nights).getAllByText('over')).toHaveLength(2);
    expect(within(nights).getAllByText('under')).toHaveLength(1);
    expect(screen.getByText('Input drift')).toBeInTheDocument();
    expect(await screen.findByText('parkinsons-risk-demo-v2-2026-11-12.json')).toBeInTheDocument();
  });

  it('shows the data: wear, delay and the hours scored', async () => {
    const { user } = await openMonitoring('/admin/monitoring?tab=data&nights=7');
    expect(await screen.findByText('Waking hours worn')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '7 nights' })).toHaveAttribute('aria-checked', 'true');
    expect(await screen.findByText('Scoring, the last 48 hours')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '90 nights' }));
    expect(screen.getByRole('radio', { name: '90 nights' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('says plainly when the engine serves nothing and drift isn’t checked', async () => {
    server.use(
      http.get(apiUrl('/v1/admin/monitoring/status'), () =>
        HttpResponse.json({
          model_id: 'parkinsons-risk-v1',
          engine: { reachable: true, ready: false, labels: [], last_error: 'v1 can’t be served' },
          scoring: { last_scored_at: null, hours_last_24h: 0 },
          drift: {
            checked: false,
            latest_night: null,
            latest_psi: null,
            nights_over: 0,
            nights_needed: 3,
            limit: 0.25,
          },
          alerts: { open: 0, acknowledged: 0 },
        }),
      ),
      http.get(apiUrl('/v1/admin/monitoring/metrics'), () =>
        HttpResponse.json({ model_id: 'parkinsons-risk-v1', nights: 30, rows: [] }),
      ),
    );
    await openMonitoring();
    const status = await screen.findByRole('list', { name: 'Service status' });
    expect(within(status).getByText('Serving nothing')).toBeInTheDocument();
    expect(within(status).getByText('v1 can’t be served')).toBeInTheDocument();
    expect(within(status).getByText('Nothing scored yet')).toBeInTheDocument();
    expect(within(status).getByText('Not checked')).toBeInTheDocument();
    expect(within(status).getByText('None open')).toBeInTheDocument();
    expect((await screen.findAllByText(/No nights with numbers yet/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /open alerts/ })).not.toBeInTheDocument();
  });

  it('says when the engine doesn’t answer at all', async () => {
    server.use(
      http.get(apiUrl('/v1/admin/monitoring/status'), () =>
        HttpResponse.json({
          model_id: null,
          engine: { reachable: false, last_error: 'No engine to ask (ENGINE_URL isn’t set).' },
          scoring: { last_scored_at: null, hours_last_24h: 0 },
          drift: {
            checked: true,
            latest_night: null,
            latest_psi: null,
            nights_over: 0,
            nights_needed: 3,
            limit: 0.25,
          },
          alerts: { open: 0, acknowledged: 0 },
        }),
      ),
    );
    await openMonitoring('/admin/monitoring?tab=releases');
    const status = await screen.findByRole('list', { name: 'Service status' });
    expect(within(status).getByText('Not answering')).toBeInTheDocument();
    expect(within(status).getByText('No data yet')).toBeInTheDocument();
  });

  it('moves the phone models to its last tab, and sends the old address there', async () => {
    const { router } = renderRoute('/admin/models', { signedInAs: 'admin' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/monitoring'));
    expect(router.state.location.search).toBe('?tab=phone');
    expect(await screen.findByRole('tab', { name: 'Phone models' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
