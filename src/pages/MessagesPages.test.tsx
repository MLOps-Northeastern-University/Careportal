import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { apiError, apiUrl } from '@/mocks/http';
import { server } from '@/mocks/server';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';
const GEORGE = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e07';

async function navigation() {
  return within(await screen.findByRole('navigation', { name: 'Main' }));
}

async function openConversation(patientId: string) {
  const user = userEvent.setup();
  renderRoute(`/patients/${patientId}/messages`);
  await screen.findByRole('heading', { level: 1, name: 'Messages' });
  return user;
}

describe('Inbox', () => {
  it('lists conversations, those waiting for an answer first', async () => {
    renderRoute('/inbox');

    const list = await screen.findByRole('list', { name: 'Conversations' });
    const rows = within(list).getAllByRole('link');
    expect(rows[0]).toHaveTextContent(/^Maria Alvarez.*1 new$/);
    expect(rows[1]).toHaveTextContent(/^Daniel Okafor/);
    expect(rows[2]).toHaveTextContent(/^Helen Brooks/);
    expect(rows[3]).toHaveTextContent(/^Thomas Weber.*You: Thanks for letting us know/);
  });

  it('shows the unread count beside Inbox in the navigation', async () => {
    renderRoute('/inbox');
    expect(await (await navigation()).findByText('3')).toBeInTheDocument();
  });

  it('is for clinicians only', async () => {
    renderRoute('/inbox', { signedInAs: 'admin' });
    expect(await screen.findByText('Patient data is for clinicians')).toBeInTheDocument();
  });
});

describe('A conversation', () => {
  it('shows the messages, oldest first, and marks them read', async () => {
    await openConversation(MARIA);

    const thread = await screen.findByRole('list', { name: 'Messages with Maria Alvarez' });
    const messages = within(thread).getAllByRole('listitem');
    expect(messages).toHaveLength(3);
    expect(messages[0]).toHaveTextContent(/Mornings are harder this week/);
    expect(messages[2]).toHaveTextContent(/take the 11 am tablet a bit earlier/);
    // Maria's one unread message is now read, so two are left in the badge.
    const nav = await navigation();
    await waitFor(() => expect(nav.getByText('2')).toBeInTheDocument());
  });

  it('sends a reply', async () => {
    const user = await openConversation(MARIA);
    const box = await screen.findByRole('textbox', { name: 'Message to Maria Alvarez' });

    await user.type(box, 'Yes, up to an hour earlier is fine. We will call you tomorrow.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    const thread = screen.getByRole('list', { name: 'Messages with Maria Alvarez' });
    expect(
      await within(thread).findByText(
        'Yes, up to an hour earlier is fine. We will call you tomorrow.',
      ),
    ).toBeInTheDocument();
    expect(within(thread).getAllByText(/^Nina Patel ·/).length).toBeGreaterThan(1);
    // The box clears once the Backend has the message, which can be just after it shows.
    await waitFor(() => expect(box).toHaveValue(''));
  });

  it('asks for something to send', async () => {
    const user = await openConversation(MARIA);
    await user.click(await screen.findByRole('button', { name: 'Send' }));
    expect(screen.getByText('Write a message first.')).toBeInTheDocument();
  });

  it('asks for a check-in, and allows only one waiting at a time', async () => {
    const user = await openConversation(MARIA);

    await user.click(await screen.findByRole('button', { name: 'Ask for a check-in now' }));

    expect(
      await screen.findByText(/Nina Patel asked for a check-in.*Waiting for an answer\./),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask for a check-in now' })).toBeDisabled();
    expect(
      screen.getByText("A check-in is waiting for Maria Alvarez's answer."),
    ).toBeInTheDocument();
  });

  it('shows when an earlier check-in was answered', async () => {
    await openConversation(HELEN);
    expect(await screen.findByText(/asked for a check-in.*Answered/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask for a check-in now' })).toBeEnabled();
  });

  it("explains why someone who hasn't enrolled can't get messages", async () => {
    await openConversation(GEORGE);
    expect(await screen.findByText(/George Mensah can't get messages/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it("shows the Backend's reason when it refuses", async () => {
    server.use(
      http.post(apiUrl('/v1/staff/patients/:patientId/messages'), () =>
        apiError(409, 'Monitoring has ended, so the app no longer receives messages.'),
      ),
    );
    const user = await openConversation(MARIA);
    await user.type(await screen.findByRole('textbox'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      await screen.findByText('Monitoring has ended, so the app no longer receives messages.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Hello');
  });

  it('is reached from the patient page', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/patients/${MARIA}`);
    await user.click(await screen.findByRole('link', { name: 'Messages' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}/messages`));
  });
});
