import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeCarePlans } from '@/features/patients/mocks/fakeCarePlans';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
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

async function openCarePlan(patientId: string) {
  const user = userEvent.setup();
  const view = renderRoute(`/patients/${patientId}/care-plan`);
  await screen.findByRole('heading', { level: 1, name: 'Care plan' });
  return { user, ...view };
}

const section = (name: string) => within(screen.getByRole('region', { name }));

describe('Care plan: details', () => {
  it('saves a corrected phone number', async () => {
    const { user } = await openCarePlan(MARIA);
    const phone = section('Details').getByLabelText('Phone');

    await user.clear(phone);
    await user.type(phone, '+1 555 0111');
    await user.click(section('Details').getByRole('button', { name: 'Save details' }));

    expect(await section('Details').findByText('Details saved.')).toBeInTheDocument();
    expect(fakePatientsDb.find(MARIA)?.phone).toBe('+1 555 0111');
  });

  it("won't end monitoring before today", async () => {
    const { user } = await openCarePlan(MARIA);
    const days = section('Details').getByLabelText('Monitoring days');

    await user.clear(days);
    await user.type(days, '10');
    await user.click(section('Details').getByRole('button', { name: 'Save details' }));

    expect(
      section('Details').getByText("Enter 23 to 90 days: they're on day 23 already."),
    ).toBeInTheDocument();
    expect(days).toHaveFocus();
  });

  it('records DBS once known, keeping the side as it was', async () => {
    const { user } = await openCarePlan(MARIA);
    const parkinsons = section("Parkinson's");
    const dbs = within(parkinsons.getByRole('group', { name: 'Deep brain stimulation' }));
    const side = within(parkinsons.getByRole('group', { name: 'More affected side' }));
    expect(side.getByRole('radio', { name: 'Right' })).toBeChecked();
    expect(dbs.getByRole('radio', { name: 'No' })).toBeChecked();

    await user.click(dbs.getByRole('radio', { name: 'Yes' }));
    await user.click(parkinsons.getByRole('button', { name: 'Save' }));

    expect(await parkinsons.findByText('Saved.')).toBeInTheDocument();
    expect(fakePatientsDb.find(MARIA)).toMatchObject({ affected_side: 'right', dbs: true });
  });

  it('says when nothing has changed', async () => {
    const { user } = await openCarePlan(MARIA);
    await user.click(section('Details').getByRole('button', { name: 'Save details' }));
    expect(await section('Details').findByText('Nothing has changed.')).toBeInTheDocument();
  });
});

describe('Care plan: watch and alerts', () => {
  it("starts from the clinic's defaults, and saves this patient's own", async () => {
    const { user } = await openCarePlan(MARIA);
    const watch = section('Watch and alerts');

    expect(await watch.findByRole('radio', { name: 'Right wrist' })).toBeChecked();
    expect(watch.getByText(/These are the clinic's defaults/)).toBeInTheDocument();
    const offTime = watch.getByLabelText('OFF time up by (hours)');
    expect(offTime).toHaveValue('1');

    await user.click(watch.getByRole('radio', { name: 'Left wrist' }));
    await user.clear(offTime);
    await user.type(offTime, '0.75');
    await user.click(watch.getByRole('button', { name: 'Save watch and alerts' }));

    // Saved: the thresholds are now this patient's own.
    expect(await watch.findByText('Set for this patient.')).toBeInTheDocument();
    expect(watch.getByText(/Last changed by Nina Patel, 21 Oct./)).toBeInTheDocument();
    expect(fakeCarePlans.get(MARIA)).toMatchObject({
      watch_wrist: 'left',
      alert_thresholds: { off_hours_increase: 0.75 },
    });
  });

  it('shows the new wrist on the patient page', async () => {
    fakeCarePlans.replace(
      MARIA,
      {
        watch_wrist: 'left',
        alert_thresholds: fakeCarePlans.get(MARIA).alert_thresholds,
      },
      'Nina Patel',
    );
    renderRoute(`/patients/${MARIA}`);
    expect(await screen.findByText('Watch on left wrist')).toBeInTheDocument();
  });

  it('is not shown before the patient enrolls', async () => {
    await openCarePlan(GEORGE);
    expect(screen.queryByRole('region', { name: 'Watch and alerts' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'End monitoring' })).not.toBeInTheDocument();
  });
});

describe('Care plan: ending monitoring', () => {
  it('asks for a reason, then ends it and goes back to the patient', async () => {
    const { user, router } = await openCarePlan(MARIA);

    await user.click(screen.getByRole('button', { name: 'End monitoring early' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await user.click(dialog.getByRole('button', { name: 'End monitoring' }));
    expect(dialog.getByText('Say why, for the record.')).toBeInTheDocument();

    await user.type(dialog.getByLabelText('Reason'), 'Admitted to hospital.');
    await user.click(dialog.getByRole('button', { name: 'End monitoring' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}`));
    expect(await screen.findByText(/^Monitoring ended/)).toBeInTheDocument();
    expect(fakePatientsDb.find(MARIA)?.status).toBe('ended');
  });

  it('can be called off', async () => {
    const { user } = await openCarePlan(MARIA);
    await user.click(screen.getByRole('button', { name: 'End monitoring early' }));
    await user.click(await screen.findByRole('button', { name: 'Keep monitoring' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(fakePatientsDb.find(MARIA)?.status).toBe('active');
  });

  it('is not offered once monitoring has ended', async () => {
    await openCarePlan(WALTER);
    expect(screen.queryByRole('region', { name: 'End monitoring' })).not.toBeInTheDocument();
    expect(section('Details').getByLabelText('Monitoring days')).toBeDisabled();
  });
});

it('is reached from the patient page', async () => {
  const user = userEvent.setup();
  const { router } = renderRoute(`/patients/${MARIA}`);
  await user.click(await screen.findByRole('link', { name: 'Care plan' }));
  await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}/care-plan`));
});
