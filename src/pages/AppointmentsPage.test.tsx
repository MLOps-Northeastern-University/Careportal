import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAppointments } from '@/features/appointments/mocks/fakeAppointments';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  // Seeded relative to now, so after the clock is set.
  fakeAppointments.reset(new Date());
  fakePatientsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

async function openTab() {
  const user = userEvent.setup();
  renderRoute('/appointments');
  await screen.findByRole('heading', { level: 1, name: 'Appointments' });
  return user;
}

const queue = () => screen.findByRole('list', { name: 'Requests waiting for a booking' });
const booked = () => within(screen.getByRole('region', { name: 'Booked' }));

async function requestOf(name: string) {
  const items = within(await queue()).getAllByRole('listitem');
  const item = items.find((li) => li.textContent?.includes(name));
  if (!item) throw new Error(`No request from ${name}`);
  return within(item);
}

/** The dialog has closed, so the page is back for role queries (a dialog hides the rest). */
const dialogClosed = () =>
  waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

async function bookedItem(name: string) {
  await dialogClosed();
  const link = await booked().findByRole('link', { name });
  const item = link.closest('li');
  if (!item) throw new Error(`No appointment for ${name}`);
  return within(item);
}

describe('The Appointments tab', () => {
  it('lists who is waiting, urgent first, without call backs, and counts them in the navigation', async () => {
    await openTab();
    const items = within(await queue()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(/Helen Brooks.*Urgent appointment/);
    expect(items[0]).toHaveTextContent('I fell twice this week');
    expect(items[1]).toHaveTextContent(/Maria Alvarez.*Appointment/);
    expect(items[1]).toHaveTextContent(/Would like:/);
    expect(await queue()).not.toHaveTextContent('evening tablet');
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    expect(await nav.findByText('2')).toHaveTextContent('2 waiting');
  });

  it('shows what is booked by day, from today', async () => {
    await openTab();
    expect(await booked().findByRole('list', { name: 'Appointments Tomorrow' })).toHaveTextContent(
      /Daniel Okafor.*Movement Disorders Clinic, room 4.*With Dr Elena Ruiz/,
    );
    const thomas = await bookedItem('Thomas Weber');
    expect(thomas.getByText('Video call')).toBeInTheDocument();
    expect(thomas.getByText('https://meet.example.org/mednova-weber')).toBeInTheDocument();
  });

  it('books a request at the time the patient asked for, and it moves to the schedule', async () => {
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Schedule' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Book Maria Alvarez' }));
    expect(dialog.getByLabelText('Date')).toHaveValue('2026-10-23');
    expect(dialog.getByLabelText('Time')).toHaveValue('09:00');
    await user.type(dialog.getByLabelText('Note to the patient (optional)'), 'Bring your diary.');
    await user.click(dialog.getByRole('button', { name: 'Book it' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(async () =>
      expect(within(await queue()).getAllByRole('listitem')).toHaveLength(1),
    );
    const maria = await bookedItem('Maria Alvarez');
    expect(maria.getByText('They asked for it')).toBeInTheDocument();
    expect(maria.getByText('Movement Disorders Clinic')).toBeInTheDocument();
  });

  it('checks the booking before sending it', async () => {
    const user = await openTab();
    await user.click((await requestOf('Helen Brooks')).getByRole('button', { name: 'Schedule' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Book Helen Brooks' }));
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(dialog.getByText('Choose a date.')).toBeInTheDocument();
    expect(dialog.getByText('Choose a time.')).toBeInTheDocument();
    expect(dialog.getByLabelText('Date')).toHaveFocus();

    await user.type(dialog.getByLabelText('Date'), '2026-10-22');
    await user.type(dialog.getByLabelText('Time'), '11:00');
    await user.click(dialog.getByRole('radio', { name: 'Video call' }));
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(dialog.getByText('Add the link the patient joins with.')).toBeInTheDocument();

    await user.type(dialog.getByLabelText('Video link'), 'https://meet.example.org/helen');
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(await (await bookedItem('Helen Brooks')).findByText('Video call')).toBeInTheDocument();
  });

  it('keeps the form open and says why when the Backend refuses', async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/requests/:requestId/answer'), () =>
        apiError(409, 'This request has been answered already.'),
      ),
    );
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Schedule' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Book Maria Alvarez' }));
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(await dialog.findByText('This request has been answered already.')).toBeInTheDocument();
  });

  it('closes a request with a note to the patient', async () => {
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Close' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Close without booking' }));
    await user.click(dialog.getByRole('button', { name: 'Close request' }));
    expect(dialog.getByText('Tell them why, so they know what happens next.')).toBeInTheDocument();
    await user.type(dialog.getByLabelText('Note to the patient'), 'We will see you on Monday.');
    await user.click(dialog.getByRole('button', { name: 'Close request' }));
    await waitFor(async () => expect(await queue()).not.toHaveTextContent('Maria Alvarez'));
  });

  it('moves an appointment to a new time', async () => {
    const user = await openTab();
    await user.click((await bookedItem('Thomas Weber')).getByRole('button', { name: 'Move' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: "Move Thomas Weber's appointment" }),
    );
    expect(dialog.getByLabelText('Video link')).toHaveValue(
      'https://meet.example.org/mednova-weber',
    );
    await user.clear(dialog.getByLabelText('Time'));
    await user.type(dialog.getByLabelText('Time'), '16:30');
    await user.click(dialog.getByRole('radio', { name: 'In person' }));
    await user.type(dialog.getByLabelText('Where'), 'Room 2');
    await user.click(dialog.getByRole('button', { name: 'Save' }));
    const thomas = await bookedItem('Thomas Weber');
    await waitFor(() => expect(thomas.getByText('Room 2')).toBeInTheDocument());
    expect(thomas.getByText(/4:30/)).toBeInTheDocument();
  });

  it('cancels an appointment after asking', async () => {
    const user = await openTab();
    await user.click((await bookedItem('Daniel Okafor')).getByRole('button', { name: 'Cancel' }));
    const confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText(/stops its reminders/)).toBeInTheDocument();
    await user.click(confirm.getByRole('button', { name: 'Cancel appointment' }));
    await waitFor(() => expect(booked().queryByText('Daniel Okafor')).not.toBeInTheDocument());
  });

  it('says so when cancelling fails', async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/appointments/:appointmentId/cancel'), () =>
        apiError(500, 'Something went wrong.'),
      ),
    );
    const user = await openTab();
    await user.click((await bookedItem('Daniel Okafor')).getByRole('button', { name: 'Cancel' }));
    const confirm = within(await screen.findByRole('alertdialog'));
    await user.click(confirm.getByRole('button', { name: 'Cancel appointment' }));
    expect(await confirm.findByText("Couldn't cancel it")).toBeInTheDocument();
  });

  it('books a new appointment for a patient chosen from the list', async () => {
    const user = await openTab();
    await user.click(screen.getByRole('button', { name: 'New appointment' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New appointment' }));
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(dialog.getByText('Choose the patient first.')).toBeInTheDocument();

    const picker = dialog.getByLabelText('Patient');
    await waitFor(() =>
      expect(within(picker).getByRole('option', { name: 'Ana Lima' })).toBeInTheDocument(),
    );
    // Ended patients can't be booked
    expect(within(picker).queryByRole('option', { name: 'Walter Kim' })).not.toBeInTheDocument();
    await user.selectOptions(picker, 'Ana Lima');
    await user.type(dialog.getByLabelText('Date'), '2026-10-27');
    await user.type(dialog.getByLabelText('Time'), '13:00');
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    expect(await bookedItem('Ana Lima')).toBeTruthy();
  });

  it('says when nothing is waiting or booked, and when the lists don’t load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/appointment-requests'), () => HttpResponse.json({ requests: [] })),
      http.get(apiUrl('/v1/staff/appointments'), () => apiError(500, 'Something went wrong.')),
    );
    await openTab();
    expect(await screen.findByText('Nobody is waiting')).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load the schedule")).toBeInTheDocument();
    const nav = within(await screen.findByRole('navigation', { name: 'Main' }));
    expect(nav.getByRole('link', { name: 'Appointments' })).toBeInTheDocument();
  });

  it('says when nothing is booked, and when requests don’t load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/appointment-requests'), () =>
        apiError(500, 'Something went wrong.'),
      ),
      http.get(apiUrl('/v1/staff/appointments'), () => HttpResponse.json({ appointments: [] })),
    );
    await openTab();
    expect(await screen.findByText("Couldn't load requests")).toBeInTheDocument();
    expect(await screen.findByText('Nothing booked')).toBeInTheDocument();
  });

  it('is for clinicians only', async () => {
    renderRoute('/appointments', { signedInAs: 'admin' });
    expect(await screen.findByText('Patient data is for clinicians')).toBeInTheDocument();
  });
});

describe("A patient's appointments", () => {
  async function openPatient(patientId: string, name: string) {
    const user = userEvent.setup();
    renderRoute(`/patients/${patientId}`);
    await screen.findByRole('heading', { level: 1, name });
    return { user, section: within(await screen.findByRole('region', { name: 'Appointments' })) };
  }

  it('shows what they asked for, not their call back, and books it there', async () => {
    const { user, section } = await openPatient(MARIA, 'Maria Alvarez');
    const waiting = await section.findByRole('list', { name: 'Waiting for a booking' });
    expect(within(waiting).getAllByRole('listitem')).toHaveLength(1);
    expect(waiting).not.toHaveTextContent('evening tablet');
    expect(section.getByText('Nothing booked.')).toBeInTheDocument();

    await user.click(within(waiting).getByRole('button', { name: 'Schedule' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Book Maria Alvarez' }));
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    const upcoming = await section.findByRole('list', { name: 'Upcoming appointments' });
    expect(within(upcoming).getAllByRole('listitem')).toHaveLength(1);
    expect(section.queryByRole('list', { name: 'Waiting for a booking' })).not.toBeInTheDocument();
  });

  it('books a follow-up for them', async () => {
    const { user, section } = await openPatient(DANIEL, 'Daniel Okafor');
    expect(await section.findByRole('list', { name: 'Upcoming appointments' })).toHaveTextContent(
      'room 4',
    );
    await user.click(section.getByRole('button', { name: 'New appointment' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'New appointment for Daniel Okafor' }),
    );
    expect(dialog.queryByLabelText('Patient')).not.toBeInTheDocument();
    await user.type(dialog.getByLabelText('Date'), '2026-11-04');
    await user.type(dialog.getByLabelText('Time'), '10:15');
    await user.click(dialog.getByRole('button', { name: 'Book it' }));
    await waitFor(async () =>
      expect(
        within(await section.findByRole('list', { name: 'Upcoming appointments' })).getAllByRole(
          'listitem',
        ),
      ).toHaveLength(2),
    );
  });

  it('offers no booking once monitoring has ended', async () => {
    const { section } = await openPatient(WALTER, 'Walter Kim');
    expect(await section.findByText('Nothing booked.')).toBeInTheDocument();
    expect(section.queryByRole('button', { name: 'New appointment' })).not.toBeInTheDocument();
  });

  it('says so when their appointments don’t load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/patients/:patientId/appointments'), () =>
        apiError(500, 'Something went wrong.'),
      ),
    );
    const { section } = await openPatient(MARIA, 'Maria Alvarez');
    expect(await section.findByText("Couldn't load appointments")).toBeInTheDocument();
  });
});
