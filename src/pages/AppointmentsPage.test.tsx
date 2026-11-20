import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeAppointments } from '@/features/appointments/mocks/fakeAppointments';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

/*
 * The clock is Wednesday 21 October 2026, 11:00 in New York (the clinic). The seed: Daniel
 * on Thursday at 10:00 with Dr Elena Ruiz, Thomas on Friday at 14:00 by video with Dr Samuel
 * Park; Maria would like Friday at 9:00, Helen asked urgently. The tests run in UTC.
 */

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

const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }));
const slot = (d: ReturnType<typeof within>, time: string) =>
  d.findByRole('radio', { name: new RegExp(`^${time}`) });

describe('The Appointments tab', () => {
  it('lists who is waiting, urgent first, without call backs, and counts them in the navigation', async () => {
    await openTab();
    const items = within(await queue()).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(/Helen Brooks.*Urgent appointment/);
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
  });

  it('books a request at the time they asked for, picked from their chip, and shows what they’ll see', async () => {
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Maria Alvarez');

    // On the day they'd like, with the time marked; the chip chooses it
    expect(
      d.getByRole('button', { name: 'Friday 23 October, they would like this day' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(await slot(d, '9:00 am, they asked for this time')).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(d.getByRole('combobox', { name: 'With' })).toHaveValue('Dr Elena Ruiz');
    await user.click(d.getByRole('button', { name: 'Fri 23 Oct · 9:00 am' }));
    await waitFor(async () =>
      expect(await slot(d, '9:00 am')).toHaveAttribute('aria-checked', 'true'),
    );

    const summary = within(d.getByRole('region', { name: 'What the patient sees' }));
    expect(summary.getByText('What Maria sees in CareLoop')).toBeInTheDocument();
    expect(d.getByRole('region', { name: 'What the patient sees' })).toHaveTextContent(
      'Fri 23 Oct · 9:00–9:30 am · In person with Dr Elena Ruiz · At the clinic',
    );
    expect(d.getByText("Times are the clinic's, in New York.")).toBeInTheDocument();

    await user.type(d.getByRole('textbox', { name: /^Note to the patient/ }), 'Bring your diary.');
    await user.click(d.getByRole('button', { name: 'Book it for Maria' }));
    const maria = await bookedItem('Maria Alvarez');
    expect(maria.getByText('They asked for it')).toBeInTheDocument();
    await waitFor(async () =>
      expect(within(await queue()).getAllByRole('listitem')).toHaveLength(1),
    );
  });

  it('shows the day’s taken times with whose they are, for the length chosen', async () => {
    const user = await openTab();
    await user.click((await requestOf('Helen Brooks')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Helen Brooks');
    await user.click(d.getByRole('button', { name: 'Thursday 22 October' }));

    const taken = await slot(d, '10:00 am, taken by Daniel Okafor');
    expect(taken).toBeDisabled();
    expect(taken).toHaveAttribute('title', 'Taken: Daniel Okafor');
    expect(await slot(d, '9:30 am')).toBeEnabled();
    // An hour from 9:30 runs into Daniel's, so it's taken too
    await user.selectOptions(d.getByLabelText('Length'), '60 min');
    await waitFor(async () => expect(await slot(d, '9:30 am, taken')).toBeDisabled());
    // Another doctor's day is free then
    await user.selectOptions(d.getByRole('combobox', { name: 'With' }), 'Dr Samuel Park');
    await waitFor(async () => expect(await slot(d, '10:00 am')).toBeEnabled());
    // Weekends can't be chosen, nor earlier months
    expect(d.getByRole('button', { name: 'Saturday 24 October, clinic closed' })).toBeDisabled();
    expect(d.getByRole('button', { name: 'Earlier month' })).toBeDisabled();
    await user.click(d.getByRole('button', { name: 'Later month' }));
    expect(d.getByText('November 2026')).toBeInTheDocument();
  });

  it('checks the booking, and creates a free video room', async () => {
    const user = await openTab();
    await user.click((await requestOf('Helen Brooks')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Helen Brooks');
    await user.click(d.getByRole('button', { name: 'Book it for Helen' }));
    expect(d.getByText('Choose a time.')).toBeInTheDocument();

    await user.click(await slot(d, '2:00 pm'));
    await user.click(d.getByRole('radio', { name: 'Video call' }));
    await user.click(d.getByRole('button', { name: 'Book it for Helen' }));
    expect(d.getByText('Add the link, or create one.')).toBeInTheDocument();

    await user.click(d.getByRole('button', { name: 'Create a link' }));
    expect((d.getByLabelText('Video link') as HTMLInputElement).value).toMatch(
      /^https:\/\/meet\.jit\.si\/MedNova-[A-Za-z0-9_-]{12}$/,
    );
    expect(d.getByText(/They join from the Care tab/)).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Book it for Helen' }));
    expect(await (await bookedItem('Helen Brooks')).findByText('Video call')).toBeInTheDocument();
  });

  it('says when the doctor is already booked then, by the times, and shows the day again', async () => {
    const user = await openTab();
    await user.click((await requestOf('Helen Brooks')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Helen Brooks');
    await user.click(d.getByRole('button', { name: 'Thursday 22 October' }));
    await slot(d, '10:00 am');
    // An exact time over Daniel's appointment: the Backend refuses it
    await user.click(d.getByRole('button', { name: 'Other time' }));
    await user.type(d.getByLabelText('Exact time'), '10:15');
    await user.click(d.getByRole('button', { name: 'Book it for Helen' }));
    expect(await d.findByRole('alert')).toHaveTextContent(
      'Dr Elena Ruiz already has an appointment from 10:00 to 10:30 with Daniel Okafor. Choose another time.',
    );
    await user.click(d.getByRole('button', { name: 'Back to the free times' }));
    expect(await slot(d, '10:00 am, taken')).toBeDisabled();
  });

  it('keeps the form open and says why when the Backend refuses for another reason', async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/requests/:requestId/answer'), () =>
        apiError(422, 'That time has passed. Choose a time ahead.'),
      ),
    );
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Maria Alvarez');
    await user.click(await slot(d, '9:00 am'));
    await user.click(d.getByRole('button', { name: 'Book it for Maria' }));
    expect(await d.findByText('That time has passed. Choose a time ahead.')).toBeInTheDocument();
  });

  it('closes a request with a note to the patient', async () => {
    const user = await openTab();
    await user.click((await requestOf('Maria Alvarez')).getByRole('button', { name: 'Close' }));
    const d = await dialog('Close without booking');
    await user.click(d.getByRole('button', { name: 'Close request' }));
    expect(d.getByText('Tell them why, so they know what happens next.')).toBeInTheDocument();
    await user.type(d.getByLabelText('Note to the patient'), 'We will see you on Monday.');
    await user.click(d.getByRole('button', { name: 'Close request' }));
    await waitFor(async () => expect(await queue()).not.toHaveTextContent('Maria Alvarez'));
  });

  it('moves an appointment, starting as it is', async () => {
    const user = await openTab();
    await user.click((await bookedItem('Thomas Weber')).getByRole('button', { name: 'Move' }));
    const d = await dialog("Move Thomas Weber's appointment");
    expect(d.getByRole('combobox', { name: 'With' })).toHaveValue('Dr Samuel Park');
    // Its own time isn't taken by itself
    expect(await slot(d, '2:00 pm')).toHaveAttribute('aria-checked', 'true');
    expect(d.getByLabelText('Video link')).toHaveValue('https://meet.example.org/mednova-weber');

    await user.click(await slot(d, '3:30 pm'));
    await user.click(d.getByRole('radio', { name: 'In person' }));
    await user.type(d.getByLabelText('Where'), 'Room 2');
    await user.click(d.getByRole('button', { name: 'Move appointment' }));
    const thomas = await bookedItem('Thomas Weber');
    await waitFor(() => expect(thomas.getByText('Room 2')).toBeInTheDocument());
    // 3:30 pm in New York is 7:30 pm in UTC, where the tests run
    expect(thomas.getByText(/7:30/)).toBeInTheDocument();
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

  it('books a new appointment for a patient chosen from the list, with someone else', async () => {
    const user = await openTab();
    await user.click(screen.getByRole('button', { name: 'New appointment' }));
    const d = await dialog('New appointment');
    await user.click(d.getByRole('button', { name: 'Book appointment' }));
    expect(d.getByText('Choose the patient.')).toBeInTheDocument();

    const picker = d.getByRole('combobox', { name: 'Patient' });
    await waitFor(() =>
      expect(within(picker).getByRole('option', { name: 'Ana Lima' })).toBeInTheDocument(),
    );
    // Ended patients can't be booked
    expect(within(picker).queryByRole('option', { name: 'Walter Kim' })).not.toBeInTheDocument();
    await user.selectOptions(picker, 'Ana Lima');
    await user.selectOptions(d.getByRole('combobox', { name: 'With' }), 'Someone else…');
    await user.type(d.getByRole('textbox', { name: 'Their name' }), 'Nurse Kim');
    await user.click(d.getByRole('button', { name: 'Monday 26 October' }));
    await user.click(await slot(d, '1:00 pm'));
    expect(d.getByText(/In person with Nurse Kim/)).toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Book appointment' }));
    expect(await (await bookedItem('Ana Lima')).findByText('With Nurse Kim')).toBeInTheDocument();
  });

  it('leaves out the times already gone today, and hides a half of the day with none left', async () => {
    const user = await openTab();
    await user.click(screen.getByRole('button', { name: 'New appointment' }));
    const d = await dialog('New appointment');
    expect(d.getByRole('button', { name: /^Wednesday 21 October/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await slot(d, '11:30 am')).toBeEnabled();
    expect(d.queryByRole('radio', { name: /^9:00 am/ })).not.toBeInTheDocument();
    expect(d.getByText('Morning')).toBeInTheDocument();
  });

  it('opens on the next open day late in the afternoon, and offers it from a day with nothing left', async () => {
    // Wednesday 16:50 in New York: the last time, 16:30, has gone
    vi.setSystemTime(new Date('2026-10-21T20:50:00Z'));
    fakeAppointments.reset(new Date());
    const user = await openTab();
    await user.click(screen.getByRole('button', { name: 'New appointment' }));
    const d = await dialog('New appointment');
    await waitFor(() =>
      expect(d.getByRole('button', { name: 'Thursday 22 October' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    expect(await slot(d, '9:00 am')).toBeEnabled();

    await user.click(d.getByRole('button', { name: /^Wednesday 21 October/ }));
    expect(await d.findByText(/No times left on Wed 21 Oct./)).toBeInTheDocument();
    expect(d.queryByText('Afternoon')).not.toBeInTheDocument();
    expect(d.queryByRole('radio', { name: /^4:30 pm/ })).not.toBeInTheDocument();
    await user.click(d.getByRole('button', { name: 'Next open day' }));
    expect(d.getByRole('button', { name: 'Thursday 22 October' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await slot(d, '9:00 am')).toBeEnabled();
  });

  it('says when a day’s times don’t load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/availability'), () => apiError(500, 'Something went wrong.')),
    );
    const user = await openTab();
    await user.click((await requestOf('Helen Brooks')).getByRole('button', { name: 'Schedule' }));
    const d = await dialog('Book Helen Brooks');
    expect(await d.findByText("Couldn't load the day's times")).toBeInTheDocument();
  });

  it('says when nothing is waiting or booked, and when the lists don’t load', async () => {
    server.use(
      http.get(apiUrl('/v1/staff/appointment-requests'), () => HttpResponse.json({ requests: [] })),
      http.get(apiUrl('/v1/staff/appointments'), () => apiError(500, 'Something went wrong.')),
    );
    await openTab();
    expect(await screen.findByText('Nobody is waiting')).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load the schedule")).toBeInTheDocument();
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
  async function openPatient(patientId: string, name: string, signedInAs?: 'doctor') {
    const user = userEvent.setup();
    renderRoute(`/patients/${patientId}`, { signedInAs });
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
    const d = await dialog('Book Maria Alvarez');
    await user.click(await slot(d, '9:00 am'));
    await user.click(d.getByRole('button', { name: 'Book it for Maria' }));
    await dialogClosed();
    const upcoming = await section.findByRole('list', { name: 'Upcoming appointments' });
    expect(within(upcoming).getAllByRole('listitem')).toHaveLength(1);
  });

  it('books a follow-up with their own doctor, preselected', async () => {
    const { user, section } = await openPatient(DANIEL, 'Daniel Okafor');
    await section.findByRole('list', { name: 'Upcoming appointments' });
    await user.click(section.getByRole('button', { name: 'New appointment' }));
    const d = await dialog('New appointment for Daniel Okafor');
    expect(d.queryByRole('combobox', { name: 'Patient' })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(d.getByRole('combobox', { name: 'With' })).toHaveValue('Dr Elena Ruiz'),
    );
    await user.click(d.getByRole('button', { name: 'Tuesday 27 October' }));
    await user.click(await slot(d, '10:30 am'));
    await user.click(d.getByRole('button', { name: 'Book appointment' }));
    await dialogClosed();
    await waitFor(async () =>
      expect(
        within(await section.findByRole('list', { name: 'Upcoming appointments' })).getAllByRole(
          'listitem',
        ),
      ).toHaveLength(2),
    );
  });

  it('with the signed-in doctor when the patient has none', async () => {
    const { user, section } = await openPatient(MARIA, 'Maria Alvarez', 'doctor');
    await user.click(await section.findByRole('button', { name: 'New appointment' }));
    const d = await dialog('New appointment for Maria Alvarez');
    await waitFor(() =>
      expect(d.getByRole('combobox', { name: 'With' })).toHaveValue('Dr Elena Ruiz'),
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
