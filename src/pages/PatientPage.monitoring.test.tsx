import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const THOMAS = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  fakePatientsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

async function openPatient(patientId: string) {
  renderRoute(`/patients/${patientId}`);
  return within(await screen.findByRole('article'));
}

/** The raw movement is collapsed at first: open it, as a clinician would. */
async function openRawMovement(patientId: string) {
  await openPatient(patientId);
  await userEvent.setup().click(await screen.findByRole('button', { name: 'Show raw movement' }));
}

function region(name: string) {
  return within(screen.getByRole('region', { name }));
}

describe('Monitoring on the patient page', () => {
  it('keeps the raw movement collapsed until asked for, and remembers it', async () => {
    const user = userEvent.setup();
    await openPatient(MARIA);
    const toggle = await screen.findByRole('button', { name: 'Show raw movement' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Raw movement' })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(await screen.findByRole('region', { name: 'Raw movement' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide raw movement' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(window.localStorage.getItem('mednova.rawMovement')).toBe('shown');
  });

  it('hides and shows each axis of the raw movement', async () => {
    const user = userEvent.setup();
    await openRawMovement(MARIA);
    const panel = within(await screen.findByRole('region', { name: 'Raw movement' }));
    await panel.findByRole('img', { name: /^Raw wrist acceleration, X, Y, Z shown/ });

    await user.click(panel.getByRole('button', { name: 'X' }));

    expect(panel.getByRole('button', { name: 'X' })).toHaveAttribute('aria-pressed', 'false');
    expect(
      await panel.findByRole('img', { name: /^Raw wrist acceleration, Y, Z shown/ }),
    ).toBeInTheDocument();
    await user.click(panel.getByRole('button', { name: 'Y' }));
    await user.click(panel.getByRole('button', { name: 'Z' }));
    expect(
      panel.getByText('Every axis is hidden. Turn one on to see the movement.'),
    ).toBeInTheDocument();
  });

  it('shows what each uploaded chunk carried', async () => {
    const user = userEvent.setup();
    await openRawMovement(MARIA);
    const panel = within(await screen.findByRole('region', { name: 'Raw movement' }));
    await panel.findByRole('img', { name: /^Raw wrist acceleration/ });

    await user.click(panel.getByRole('button', { name: 'Show what was sent' }));

    const table = panel.getByRole('table', { name: 'What was sent, chunk by chunk' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Chunk', 'Samples', 'Worn', 'Received', 'Upload delay', 'Movement', 'Peak']);
    expect(panel.queryByText('Show as table')).not.toBeInTheDocument();
    expect(within(table).getAllByText('60,000').length).toBeGreaterThan(0);
    expect(within(table).getAllByText('20 s').length).toBeGreaterThan(0);
    expect(panel.getByText(/chunks, .* samples, .* min recorded/)).toBeInTheDocument();
  });

  it('offers windows from 30 minutes to a week', async () => {
    await openRawMovement(MARIA);
    const panel = within(await screen.findByRole('region', { name: 'Raw movement' }));

    const options = panel.getByRole('combobox', { name: 'Minutes of raw movement to show' });
    expect(
      within(options)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Last 30 min', 'Last 60 min', 'Last 2 hours', 'Last 24 hours', 'Last week']);
  });

  it('shows the raw movement the watch sent, and lets you pause it', async () => {
    const user = userEvent.setup();
    await openRawMovement(MARIA);

    const panel = await screen.findByRole('region', { name: 'Raw movement' });
    expect(
      await within(panel).findByRole('img', { name: /^Raw wrist acceleration/ }),
    ).toBeInTheDocument();
    expect(panel).toHaveTextContent(/Newest chunk received/);
    const live = within(panel).getByRole('button', { name: /^Live/ });
    expect(live).toHaveAttribute('aria-pressed', 'true');
    await user.click(live);
    expect(within(panel).getByRole('button', { name: 'Paused' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows the headline numbers, with the change in OFF time called out', async () => {
    await openPatient(MARIA);

    const tiles = await screen.findByRole('region', { name: 'Averages over the last 14 days' });
    expect(tiles).toHaveTextContent('Daily OFF time3.5 hWorse: +1.3 h vs first week');
    expect(tiles).toHaveTextContent('Dose adherence100%');
    expect(tiles).toHaveTextContent('Wear time92%');
  });

  it('says which wrist the watch is on and when it last synced', async () => {
    const patient = await openPatient(MARIA);

    expect(await patient.findByText('Watch on right wrist')).toBeInTheDocument();
    expect(patient.getByText('Synced 6 min ago')).toBeInTheDocument();
  });

  it("shows today's timeline first, summed up for screen readers", async () => {
    await openPatient(MARIA);

    const chart = await screen.findByRole('img', { name: /^Symptom timeline, Today:/ });
    expect(chart.getAttribute('aria-label')).toMatch(/2 of 2 doses due so far taken\.$/);
    expect(region('Symptom timeline').getByRole('radio', { name: 'Day' })).toBeChecked();
  });

  it('goes back a day, and out to the whole week', async () => {
    const user = userEvent.setup();
    await openPatient(MARIA);
    await screen.findByRole('img', { name: /^Symptom timeline, Today:/ });

    await user.click(region('Symptom timeline').getByRole('button', { name: 'Earlier' }));
    expect(
      await screen.findByRole('img', { name: /^Symptom timeline, Yesterday:.*4 of 4 doses/ }),
    ).toBeInTheDocument();

    await user.click(region('Symptom timeline').getByRole('radio', { name: 'Week' }));
    expect(
      await screen.findByRole('img', {
        name: /^Symptom timeline, [A-Z][a-z]{2} [0-9]+ [A-Z][a-z]+ to Today:/,
      }),
    ).toBeInTheDocument();
    expect(region('Symptom timeline').getByRole('button', { name: 'Later' })).toBeDisabled();
  });

  it('turns Live mode on and off from the timeline, and says so', async () => {
    const user = userEvent.setup();
    await openPatient(MARIA);
    await screen.findByRole('img', { name: /^Symptom timeline, Today:/ });
    const live = await region('Symptom timeline').findByRole('button', { name: 'Live mode' });
    expect(live).toHaveAttribute('aria-pressed', 'false');

    await user.click(live);

    expect(
      await region('Symptom timeline').findByText(/Live: the watch sends a minute/),
    ).toBeInTheDocument();
    expect(region('Symptom timeline').getByRole('button', { name: 'Live mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(region('Symptom timeline').getByRole('button', { name: 'Live mode' }));
    expect(
      await region('Symptom timeline').findByRole('button', { name: 'Live mode', pressed: false }),
    ).toBeInTheDocument();
  });

  it('says the timeline can be zoomed in to single windows', async () => {
    await openPatient(MARIA);
    await screen.findByRole('img', { name: /^Symptom timeline, Today:/ });
    expect(
      region('Symptom timeline').getByText(/down to single 10-second windows/),
    ).toBeInTheDocument();
  });

  it("has the day's numbers as a table, hour by hour", async () => {
    const user = userEvent.setup();
    await openPatient(MARIA);
    await screen.findByRole('img', { name: /^Symptom timeline, Today:/ });

    await user.click(region('Symptom timeline').getByText('Show as table'));
    const table = region('Symptom timeline').getByRole('table', {
      name: 'Symptoms by hour, Today',
    });

    const rows = within(table).getAllByRole('row');
    expect(rows[0]).toHaveTextContent('HourTremor, 0 to 2 (average)Chance of being OFF (average)');
    expect(within(table).getByText(/Levodopa\/Carbidopa \(7 am\): taken/)).toBeInTheDocument();
    expect(within(table).getByText(/Levodopa\/Carbidopa \(7 pm\): to come/)).toBeInTheDocument();
  });

  it('shows how long a dose works now and in the first week', async () => {
    await openPatient(MARIA);

    expect(
      await screen.findByText(/^ON from about .* after a dose \(first week: to .*\)\.$/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /^Average tremor estimate around a Levodopa\/Carbidopa dose/,
      }),
    ).toBeInTheDocument();
  });

  it('shows the OFF time trend over the whole period', async () => {
    const user = userEvent.setup();
    await openPatient(MARIA);
    await screen.findByRole('img', { name: /^Daily OFF time over 23 days\./ });

    await user.click(region('OFF time trend').getByText('Show as table'));
    const rows = within(region('OFF time trend').getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(24);
    expect(rows[1]).toHaveTextContent(/^21 Oct/);
  });

  it('marks low wear time as a data issue, and days too thin to tell', async () => {
    const user = userEvent.setup();
    await openPatient(THOMAS);

    expect(await screen.findByText('Data issue:')).toBeInTheDocument();
    await screen.findByRole('img', { name: /^Daily OFF time over/ });
    await user.click(region('OFF time trend').getByText('Show as table'));
    expect(region('OFF time trend').getAllByText('Worn too little to tell').length).toBeGreaterThan(
      0,
    );
  });

  it('shows the last days of a finished period, without a sync time', async () => {
    const patient = await openPatient(WALTER);

    expect(
      await screen.findByRole('img', { name: /^Symptom timeline, [A-Z][a-z]{2} 1 Sept:/ }),
    ).toBeInTheDocument();
    expect(patient.getByText('Watch on left wrist')).toBeInTheDocument();
    expect(patient.queryByText(/^Synced/)).not.toBeInTheDocument();
  });

  it('asks for no watch data before the patient enrolls', async () => {
    const summaryRequests = vi.fn<() => void>();
    const record = ({ request }: { request: Request }) => {
      if (request.url.includes('/monitoring/')) summaryRequests();
    };
    server.events.on('request:start', record);
    const patient = await openPatient(GEORGE);

    expect(patient.queryByText('Symptom timeline')).not.toBeInTheDocument();
    expect(summaryRequests).not.toHaveBeenCalled();
    server.events.removeListener('request:start', record);
  });

  it('keeps the rest of the page when monitoring data fails to load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/patients/:patientId/monitoring/summary'), () =>
        apiError(403, 'Monitoring data is for the care team only.'),
      ),
    );
    const patient = await openPatient(MARIA);

    expect(await patient.findByText("Couldn't load monitoring data")).toBeInTheDocument();
    expect(patient.getByText('Monitoring data is for the care team only.')).toBeInTheDocument();
    expect(patient.getByRole('region', { name: 'Medicines' })).toBeInTheDocument();
  });

  it('shows a failed chart on its own, with a retry', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(
        apiUrl('/v1/staff/patients/:patientId/monitoring/trend'),
        () => apiError(403, 'Not allowed.'),
        { once: true },
      ),
    );
    await openPatient(MARIA);

    expect(await screen.findByText("Couldn't load the OFF time trend")).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /^Symptom timeline/ })).toBeInTheDocument();
    await user.click(region('OFF time trend').getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('img', { name: /^Daily OFF time over/ })).toBeInTheDocument();
  });
});
