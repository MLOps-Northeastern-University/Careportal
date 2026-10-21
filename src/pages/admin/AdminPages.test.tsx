import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fakeCarePlans } from '@/features/patients/mocks/fakeCarePlans';
import { fakeAccountsDb } from '@/mocks/fakeAccounts';
import { fakeAudit } from '@/mocks/fakeAudit';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';

async function openAdmin(path: string) {
  const user = userEvent.setup();
  const view = renderRoute(path, { signedInAs: 'admin' });
  return { user, ...view };
}

function staffRow(name: string) {
  const row = screen.getAllByRole('row').find((r) => r.textContent?.includes(name));
  if (!row) throw new Error(`No row for ${name}`);
  return within(row);
}

describe('Admin area access', () => {
  it('starts admins on the staff page, and shows only admin navigation', async () => {
    const { router } = await openAdmin('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Staff' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin/staff');
    expect(screen.getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Patients' })).not.toBeInTheDocument();
  });

  it('keeps clinicians out', async () => {
    renderRoute('/admin/models');
    expect(await screen.findByText('This area is for admins')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Staff' })).not.toBeInTheDocument();
  });
});

describe('Staff', () => {
  it('lists every account by name, with the admin unable to change their own', async () => {
    await openAdmin('/admin/staff');
    await screen.findByText('Chris Lee');

    expect(staffRow('Alex Morgan').getByRole('combobox')).toBeDisabled();
    expect(staffRow('Sam Okoro').getByText('Turned off')).toBeInTheDocument();
    expect(staffRow('Chris Lee').getByRole('combobox')).toHaveValue('none');
  });

  it('gives a role, which takes effect at the next sign-in', async () => {
    const { user } = await openAdmin('/admin/staff');
    await screen.findByText('Chris Lee');

    await user.selectOptions(staffRow('Chris Lee').getByRole('combobox'), 'nurse');

    expect(
      await screen.findByText(/Chris Lee is now: Nurse\. It applies at their next sign-in\./),
    ).toBeInTheDocument();
    expect(fakeAccountsDb.byEmail('newstaff@mednova-hospital.org')?.role).toBe('nurse');
    expect(fakeAudit.all()[0]).toMatchObject({
      action: 'staff.updated',
      detail: 'newstaff@mednova-hospital.org: role none → nurse',
    });
  });

  it('turns an account off after asking, and back on', async () => {
    const { user } = await openAdmin('/admin/staff');
    await screen.findByText('Nina Patel');

    await user.click(staffRow('Nina Patel').getByRole('button', { name: /Turn off/ }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn off' }),
    );
    expect(await staffRow('Nina Patel').findByText('Turned off')).toBeInTheDocument();
    expect(fakeAccountsDb.byEmail('nurse@mednova-hospital.org')?.disabled).toBe(true);

    await user.click(staffRow('Nina Patel').getByRole('button', { name: 'Turn on' }));
    await waitFor(() =>
      expect(fakeAccountsDb.byEmail('nurse@mednova-hospital.org')?.disabled).toBe(false),
    );
  });

  it('invites someone with a hospital email', async () => {
    const { user } = await openAdmin('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Invite staff' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Invite staff' }));

    await user.type(dialog.getByLabelText('Name'), 'Ada Obi');
    await user.type(dialog.getByLabelText('Hospital email'), 'ada@gmail.com');
    await user.click(dialog.getByRole('button', { name: 'Send invite' }));
    expect(dialog.getByText('Use their hospital email address.')).toBeInTheDocument();

    await user.clear(dialog.getByLabelText('Hospital email'));
    await user.type(dialog.getByLabelText('Hospital email'), 'ada.obi@mednova-hospital.org');
    await user.selectOptions(dialog.getByLabelText('Role'), 'doctor');
    await user.click(dialog.getByRole('button', { name: 'Send invite' }));

    expect(
      await screen.findByText('Invite sent to ada.obi@mednova-hospital.org.'),
    ).toBeInTheDocument();
    expect(staffRow('Ada Obi').getByRole('combobox')).toHaveValue('doctor');
  });

  it('refuses an email that already has an account', async () => {
    const { user } = await openAdmin('/admin/staff');
    await user.click(await screen.findByRole('button', { name: 'Invite staff' }));
    const dialog = within(await screen.findByRole('dialog'));

    await user.type(dialog.getByLabelText('Name'), 'Nina Again');
    await user.type(dialog.getByLabelText('Hospital email'), 'nurse@mednova-hospital.org');
    await user.selectOptions(dialog.getByLabelText('Role'), 'nurse');
    await user.click(dialog.getByRole('button', { name: 'Send invite' }));

    expect(
      await dialog.findByText('An account with this email already exists.'),
    ).toBeInTheDocument();
  });
});

describe('Audit log', () => {
  it('shows what clinicians did, newest first, by patient ID only', async () => {
    fakeAudit.record(
      { email: 'doctor@mednova-hospital.org', displayName: 'Dr Elena Ruiz' },
      'patient.viewed',
      { patientId: HELEN },
    );
    await openAdmin('/admin/audit');

    const rows = await screen.findAllByRole('row');
    expect(rows[1]).toHaveTextContent(/Dr Elena Ruiz.*Opened a patient.*…0a1b2c3d4e03/);
    expect(screen.queryByText('Helen Brooks')).not.toBeInTheDocument();
  });

  it('records a clinician opening a patient', async () => {
    renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });

    expect(fakeAudit.all()[0]).toMatchObject({
      action: 'patient.viewed',
      actor_email: 'nurse@mednova-hospital.org',
      patient_id: MARIA,
    });
  });

  it('filters by action and by patient', async () => {
    const { user } = await openAdmin('/admin/audit');
    await screen.findAllByRole('row');

    await user.selectOptions(screen.getByLabelText('Action'), 'model.rollout');
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('tremor_estimator 3.3.0 at 10%')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Action'), '');
    await user.type(screen.getByLabelText('Patient ID'), MARIA);
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('row')
          .slice(1)
          .every((row) => row.textContent?.includes('…0a1b2c3d4e01')),
      ).toBe(true),
    );
  });

  it('pages through long logs', async () => {
    for (let i = 0; i < 30; i++) {
      fakeAudit.record(
        { email: 'nurse@mednova-hospital.org', displayName: 'Nina Patel' },
        'signed_in',
      );
    }
    const { user } = await openAdmin('/admin/audit');

    expect(await screen.findByText('1–25 of 46')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Older' }));
    expect(await screen.findByText('26–46 of 46')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Older' })).toBeDisabled();
  });
});

describe('Models', () => {
  it('widens a rollout step by step, then makes it live', async () => {
    const { user } = await openAdmin('/admin/models');
    const card = within(await screen.findByRole('region', { name: 'Tremor estimator' }));

    await user.click(card.getByRole('button', { name: 'Widen to 50%' }));
    await waitFor(() =>
      expect(
        card.getByRole('progressbar', { name: 'Share of predictions on 3.3.0' }),
      ).toHaveAttribute('aria-valuenow', '50'),
    );

    await user.click(card.getByRole('button', { name: 'Make it live' }));
    // Live now: the old version is what a rollback goes back to.
    expect(await card.findByRole('button', { name: 'Roll back to 3.2.0' })).toBeInTheDocument();
    expect(card.getByText('Live version').nextElementSibling).toHaveTextContent('3.3.0');
  });

  it('rolls back after asking, and offers no older version as a rollout', async () => {
    const { user } = await openAdmin('/admin/models');
    const card = within(await screen.findByRole('region', { name: 'Dyskinesia detector' }));

    expect(card.getByText('Degraded')).toBeInTheDocument();
    expect(card.queryByRole('button', { name: /Start rollout/ })).not.toBeInTheDocument();
    await user.click(card.getByRole('button', { name: 'Roll back to 1.4.0' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Roll back to 1.4.0',
      }),
    );

    await waitFor(() =>
      expect(card.getByText('Live version').nextElementSibling).toHaveTextContent('1.4.0'),
    );
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'model.rollback' });
  });

  it('shows small error rates to a tenth of a percent', async () => {
    await openAdmin('/admin/models');
    const card = within(await screen.findByRole('region', { name: 'Tremor estimator' }));
    expect(card.getByText('0.3%')).toBeInTheDocument();
  });
});

describe('Settings', () => {
  it("changes the defaults, which patients on the clinic's defaults then follow", async () => {
    const { user } = await openAdmin('/admin/settings');
    const offTime = await screen.findByLabelText('OFF time up by (hours)');

    await user.clear(offTime);
    await user.type(offTime, '1.5');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() =>
      expect(fakeCarePlans.get(MARIA).alert_thresholds.off_hours_increase).toBe(1.5),
    );
    expect(await screen.findByLabelText('OFF time up by (hours)')).toHaveValue('1.5');
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'settings.replaced' });
  });

  it('checks what was typed before saving', async () => {
    const { user } = await openAdmin('/admin/settings');
    const days = await screen.findByLabelText('Default monitoring days');

    await user.clear(days);
    await user.type(days, '0');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(screen.getByText('Enter 1 to 90 days.')).toBeInTheDocument();
    expect(days).toHaveFocus();
  });
});
