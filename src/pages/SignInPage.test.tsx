import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { describe, expect, it, vi } from 'vitest';
import { setAccessTokenSource } from '@/api/accessToken';
import { SignInError } from '@/features/auth';
import { listPatients } from '@/features/patients/api/patientsApi';
import { fakeIdToken } from '@/mocks/fakeAccounts';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

async function signIn(email: string, password = 'mednova-demo') {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Hospital email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  return user;
}

describe('The sign-in page', () => {
  it('says the monitoring is online when the Backend answers, and who may sign in', async () => {
    renderRoute('/sign-in', { signedInAs: null });

    expect(await screen.findByRole('status')).toHaveTextContent('Monitoring online');
    expect(screen.getByText(/Hospital accounts only/)).toBeInTheDocument();
    expect(screen.getByText('10 s')).toBeInTheDocument();
  });

  it("says it's offline when the Backend doesn't answer", async () => {
    server.use(http.get(apiUrl('/health'), () => apiError(503, 'Unavailable')));
    renderRoute('/sign-in', { signedInAs: null });

    expect(await screen.findByRole('status')).toHaveTextContent('Monitoring offline');
  });
});

describe('Signing in', () => {
  it('sends a signed-out visitor to sign in, then back where they were going', async () => {
    const { router } = renderRoute(`/patients/${MARIA}`, { signedInAs: null });

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    await signIn('nurse@mednova-hospital.org');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/patients/${MARIA}`);
  });

  it('starts clinicians on the patient list', async () => {
    const { router } = renderRoute('/sign-in', { signedInAs: null });
    await signIn('Doctor@MedNova-Hospital.org');

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'));
    expect(screen.getByText('Dr Elena Ruiz')).toBeInTheDocument();
  });

  it('says when the email and password do not match, without saying which', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    await signIn('nurse@mednova-hospital.org', 'wrong');

    expect(
      await screen.findByText('That email and password don’t match an account.'),
    ).toBeInTheDocument();
  });

  it('refuses a personal email before trying, as the Backend would', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    await signIn('someone@gmail.com');

    expect(
      await screen.findByText('Please sign in with your hospital account.'),
    ).toBeInTheDocument();
  });

  it('refuses an account no admin has given a role, and points patients to the app', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    await signIn('newstaff@mednova-hospital.org');

    expect(await screen.findByText(/This account can't use the care portal\./)).toBeInTheDocument();
    expect(screen.getByText(/Patients use the CareLoop app\./)).toBeInTheDocument();
  });

  it('refuses a turned-off account', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    await signIn('former@mednova-hospital.org');

    expect(await screen.findByText(/This account has been turned off\./)).toBeInTheDocument();
  });

  it('checks the fields before sending anything', async () => {
    const user = userEvent.setup();
    renderRoute('/sign-in', { signedInAs: null });

    await user.click(await screen.findByRole('button', { name: 'Sign in' }));

    expect(screen.getByText('Enter your hospital email address.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Hospital email')).toHaveFocus();
  });

  it('fills in a demo account in development', async () => {
    const user = userEvent.setup();
    renderRoute('/sign-in', { signedInAs: null });

    await user.click(await screen.findByRole('button', { name: /admin@mednova-hospital\.org/ }));

    expect(screen.getByLabelText('Hospital email')).toHaveValue('admin@mednova-hospital.org');
    expect(screen.getByLabelText('Password')).toHaveValue('mednova-demo');
  });

  it('sends someone already signed in straight on', async () => {
    const { router } = renderRoute('/sign-in');
    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'));
  });
});

describe('Roles', () => {
  it('keeps admins out of patient data', async () => {
    renderRoute('/patients', { signedInAs: 'admin' });

    expect(await screen.findByText('Patient data is for clinicians')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Patients' })).not.toBeInTheDocument();
  });

  it('shows clinicians the patient list in the navigation', async () => {
    renderRoute('/account', { signedInAs: 'doctor' });

    expect(await screen.findByRole('link', { name: 'Patients' })).toBeInTheDocument();
  });
});

describe('Signing out', () => {
  it('returns to sign-in and forgets every patient it loaded', async () => {
    const user = userEvent.setup();
    const { queryClient, router } = renderRoute(`/patients/${MARIA}`);
    await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
    expect(queryClient.getQueryCache().getAll().length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sign-in');
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('signs out when the Backend says the session is over', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/patients'), () => apiError(401, 'Missing or invalid sign-in.')),
    );
    renderRoute('/patients');

    expect(
      await screen.findByText('Your session ended. Please sign in again.'),
    ).toBeInTheDocument();
  });
});

describe('The fake API checks sign-in like the Backend', () => {
  it('refuses a call with no token', async () => {
    setAccessTokenSource(() => Promise.resolve(null));
    await expect(listPatients()).rejects.toMatchObject({
      status: 401,
      message: 'Missing or invalid sign-in.',
    });
  });

  it('refuses an admin on clinician endpoints', async () => {
    setAccessTokenSource(() => Promise.resolve(fakeIdToken('fake-staff-admin')));
    await expect(listPatients()).rejects.toMatchObject({
      status: 403,
      message: "This account can't use the care portal.",
    });
  });

  it('stops accepting a turned-off account’s token', async () => {
    setAccessTokenSource(() => Promise.resolve(fakeIdToken('fake-staff-former')));
    await expect(listPatients()).rejects.toMatchObject({ status: 401 });
  });
});

describe('Resetting a password', () => {
  it('gives the same answer whether or not the account exists', async () => {
    const user = userEvent.setup();
    renderRoute('/sign-in', { signedInAs: null });

    await user.click(await screen.findByRole('link', { name: 'Forgot password?' }));
    await user.type(await screen.findByLabelText('Hospital email'), 'nobody@mednova-hospital.org');
    await act(() => user.click(screen.getByRole('button', { name: 'Send reset link' })));

    expect(
      await screen.findByText(/If nobody@mednova-hospital\.org is a care team account/),
    ).toBeInTheDocument();
  });
});

describe('Sign-in hardening', () => {
  it('locks an account after five wrong passwords, even for the right one', async () => {
    renderRoute('/sign-in', { signedInAs: null });
    const user = userEvent.setup();
    const email = await screen.findByLabelText('Hospital email');
    const password = screen.getByLabelText('Password');
    await user.type(email, 'nurse@mednova-hospital.org');
    for (let i = 0; i < 5; i++) {
      await user.clear(password);
      await user.type(password, `wrong-${i}`);
      await user.click(screen.getByRole('button', { name: 'Sign in' }));
      await screen.findByText('That email and password don’t match an account.');
    }

    await user.clear(password);
    await user.type(password, 'mednova-demo');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText(/^Too many tries/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });

  it("shows a plain message, never the error's details, when something unexpected fails", async () => {
    const { authClient } = renderRoute('/sign-in', { signedInAs: null });
    vi.spyOn(authClient, 'signIn').mockRejectedValue(new Error('auth/internal at firebase.js:812'));

    await signIn('nurse@mednova-hospital.org');

    expect(
      await screen.findByText("Sign-in isn't available right now. Please try again in a moment."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/firebase/)).not.toBeInTheDocument();
  });

  it('lets password managers fill the form, and never shows the password', async () => {
    renderRoute('/sign-in', { signedInAs: null });

    expect(await screen.findByLabelText('Hospital email')).toHaveAttribute(
      'autocomplete',
      'username',
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  });
});

describe('Resetting a password, when it fails', () => {
  async function requestReset(email: string, fails?: Error) {
    const user = userEvent.setup();
    const { authClient } = renderRoute('/sign-in/reset', { signedInAs: null });
    if (fails) vi.spyOn(authClient, 'sendPasswordReset').mockRejectedValue(fails);
    await user.type(await screen.findByLabelText('Hospital email'), email);
    await act(() => user.click(screen.getByRole('button', { name: 'Send reset link' })));
  }

  it('checks the address first', async () => {
    await requestReset('not an email');
    expect(await screen.findByText('Enter your hospital email address.')).toBeInTheDocument();
  });

  it("says why, when sign-in can't send it", async () => {
    await requestReset('nurse@mednova-hospital.org', new SignInError('too_many_attempts'));
    expect(await screen.findByText(/^Too many tries/)).toBeInTheDocument();
  });

  it("shows a plain message, never the error's details, for anything else", async () => {
    await requestReset('nurse@mednova-hospital.org', new Error('smtp relay 10.0.0.12 refused'));
    expect(
      await screen.findByText("Sign-in isn't available right now. Please try again in a moment."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/smtp/)).not.toBeInTheDocument();
  });
});
