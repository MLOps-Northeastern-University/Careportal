import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { fakeVisitsDb } from '@/features/visits/mocks/fakeVisits';
import { fakeAccountsDb } from '@/mocks/fakeAccounts';
import { fakeAudit } from '@/mocks/fakeAudit';
import { renderRoute } from '@/test/render';

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T15:00:00Z'));
  fakePatientsDb.reset();
  fakeVisitsDb.reset();
  fakeAccountsDb.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

const region = (name: string) => within(screen.getByRole('region', { name }));

async function openPatient(as: 'doctor' | 'nurse' = 'doctor') {
  const user = userEvent.setup();
  const view = renderRoute(`/patients/${MARIA}`, { signedInAs: as });
  await screen.findByRole('heading', { level: 1, name: 'Maria Alvarez' });
  return { user, ...view };
}

describe('Overview', () => {
  it('briefs before the visit: the watch numbers, medicines now and the last plan', async () => {
    await openPatient();
    const overview = within(await screen.findByRole('region', { name: 'Overview' }));

    expect(
      await overview.findByRole('region', { name: 'Averages over the last 14 days' }),
    ).toBeInTheDocument();
    expect(overview.getByRole('region', { name: 'Medicines now' })).toHaveTextContent(
      'Levodopa/Carbidopa',
    );
    expect(await overview.findByText(/Consider a fifth daily dose/)).toBeInTheDocument();
  });
});

describe('Last visit on the patient page', () => {
  it('sums up the latest visit, and what changed since the one before', async () => {
    await openPatient();
    const last = within(
      await screen.findByRole('region', { name: /^Last visit · 19 Oct, video, OFF/ }),
    );

    expect(last.getByText('32 OFF')).toBeInTheDocument();
    expect(last.getByText('Was 24 ON, 29 Sept')).toBeInTheDocument();
    expect(last.getByText('Drops 24/8')).toBeInTheDocument();
    expect(last.getByText('Orthostatic hypotension')).toBeInTheDocument();
    expect(last.getByText('Freezing of gait')).toBeInTheDocument();
    expect(last.getByText('Sleep')).toBeInTheDocument();
    expect(last.getByText('24 Oct')).toBeInTheDocument();
  });
});

describe('Visits', () => {
  it('lists every visit with what stands out, and charts the motor score', async () => {
    await openPatient();
    const history = within(await screen.findByRole('list', { name: 'Visit history' }));

    const rows = history.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent(/19 Oct.*Part III 32 OFF.*1 fall.*BP drop 24\/8.*1 concern/);
    expect(
      screen.getByRole('img', {
        name: /MDS-UPDRS Part III at 2 visits: 24 ON on 29 Sept, 32 OFF on 19 Oct/,
      }),
    ).toBeInTheDocument();
  });

  it("opens a visit's full record, with the clinician's tremor rating against the watch", async () => {
    const { user } = await openPatient();
    const history = within(await screen.findByRole('list', { name: 'Visit history' }));

    await user.click(history.getByText('19 Oct'));

    const latest = within(history.getAllByRole('listitem')[0] as HTMLElement);
    expect(await latest.findByText('Rest tremor: clinician and watch')).toBeInTheDocument();
    await waitFor(() =>
      expect(history.getAllByRole('listitem')[0]).toHaveTextContent(
        /Clinician 3 \(Moderate, severe on the diary's scale\) · watch \d\.\d of 2/,
      ),
    );
    expect(latest.getByText('The watch agrees with the clinician.')).toBeInTheDocument();
    expect(latest.getByText('24/8 · orthostatic hypotension')).toBeInTheDocument();
    expect(latest.getByText(/Consider a fifth daily dose/)).toBeInTheDocument();
  });
});

describe('A visit', () => {
  /** From the patient's page: Start visit, which opens the new visit. */
  async function startVisit(as: 'doctor' | 'nurse' = 'doctor') {
    const view = await openPatient(as);
    const start = await screen.findByRole('button', { name: 'Start visit' });
    await waitFor(() => expect(start).toBeEnabled());
    await view.user.click(start);
    await screen.findByRole('heading', { level: 1, name: 'Visit' });
    return view;
  }
  const inProgress = () => fakeVisitsDb.visits(MARIA).find((v) => v.status === 'in_progress');
  const stepHeading = () =>
    within(screen.getByRole('form', { name: 'Visit for Maria Alvarez' })).getByRole('heading', {
      level: 2,
    });
  const steps = () => within(screen.getByRole('navigation', { name: 'Visit steps' }));

  // Types into a dozen fields one key at a time, so it needs more than the default 5 seconds.
  it('is started by the doctor, filled in a step at a time, and signed with its note', async () => {
    const { user, router } = await startVisit('doctor');
    expect(stepHeading()).toHaveTextContent('Visit');
    expect(inProgress()).toMatchObject({
      started_by_name: 'Dr Elena Ruiz',
      medication_state: null,
    });

    await user.click(screen.getByRole('radio', { name: /^OFF/ }));
    await user.click(screen.getByRole('button', { name: 'Next: motor exam' }));

    expect(stepHeading()).toHaveTextContent('Motor exam');
    expect(stepHeading()).toHaveFocus();
    await user.type(screen.getByLabelText('Part III total'), '30');
    await user.click(screen.getByRole('radio', { name: '2 · Mild' }));
    await user.click(screen.getByRole('radio', { name: '2 · Both sides, balance intact' }));
    await user.click(screen.getByRole('button', { name: 'Next: daily life and falls' }));

    await user.type(screen.getByLabelText('Falls since the last visit'), '0');
    await user.click(screen.getByRole('button', { name: 'Next: blood pressure' }));

    const lying = within(screen.getByRole('group', { name: 'Lying, after 5 minutes' }));
    await user.type(lying.getByLabelText('Systolic'), '130');
    await user.type(lying.getByLabelText('Diastolic'), '80');
    const standing = within(screen.getByRole('group', { name: 'Standing, after 3 minutes' }));
    await user.type(standing.getByLabelText('Systolic'), '105');
    await user.type(standing.getByLabelText('Diastolic'), '72');
    expect(
      screen.getByText(/Drops 25\/8 on standing\. That meets orthostatic hypotension/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next: yearly checks' }));

    const sleep = within(
      screen.getByRole('radiogroup', { name: 'Sleep, including acting out dreams' }),
    );
    await user.click(sleep.getByRole('radio', { name: 'Concern' }));
    await user.click(screen.getByLabelText('Physiotherapy'));
    await user.click(screen.getByRole('button', { name: 'Next: plan and note' }));

    await user.type(screen.getByRole('textbox', { name: 'Visit note' }), 'Seen in clinic.');
    await user.type(screen.getByRole('textbox', { name: 'Plan' }), 'Move to five doses a day.');
    await user.click(screen.getByRole('button', { name: 'In 3 months' }));
    expect(screen.getByLabelText('Next visit')).toHaveValue('2027-01-21');

    // The step list sums up what's been entered so far.
    expect(steps().getByRole('button', { name: /^Motor exam/ })).toHaveTextContent(
      'Part III 30 · tremor 2 · H&Y 2',
    );
    expect(steps().getByRole('button', { name: /^Blood pressure/ })).toHaveTextContent(
      '130/80 → 105/72',
    );

    await user.click(screen.getByRole('button', { name: 'Next: review and save' }));
    expect(stepHeading()).toHaveTextContent('Review and save');
    expect(screen.getByText('25/8 · orthostatic hypotension')).toBeInTheDocument();
    expect(screen.getByText('Seen in clinic.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign visit' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}`));
    const last = within(
      await screen.findByRole('region', {
        name: /^Last visit · 21 Oct, in clinic, OFF · Dr Elena Ruiz/,
      }),
    );
    expect(last.getByText('30 OFF')).toBeInTheDocument();
    expect(last.getByText('Was 32 OFF, 19 Oct')).toBeInTheDocument();
    expect(fakeVisitsDb.visits(MARIA)[0]).toMatchObject({
      status: 'signed',
      updrs_part3_total: 30,
      rest_tremor_score: 2,
      hoehn_yahr: 2,
      referrals: ['physiotherapy'],
      next_visit_on: '2027-01-21',
      note: 'Seen in clinic.',
      signed_by_name: 'Dr Elena Ruiz',
    });
    expect(fakeAudit.all().map((e) => e.action)).toEqual(
      expect.arrayContaining(['visit.started', 'visit.signed']),
    );
  }, 20_000);

  it('saves as it goes, and can be picked up again from the patient page', async () => {
    const { user } = await startVisit('nurse');
    await user.click(screen.getByRole('radio', { name: /^ON/ }));
    await user.click(steps().getByRole('button', { name: /^Daily life/ }));
    await user.type(screen.getByLabelText('Falls since the last visit'), '1');

    expect(await screen.findByText(/^Saved/)).toBeInTheDocument();
    await waitFor(() =>
      expect(inProgress()).toMatchObject({ medication_state: 'on', falls_since_last_visit: 1 }),
    );

    await user.click(screen.getByRole('button', { name: 'Save and close' }));
    expect(await screen.findByText(/started 21 Oct, 3:00 pm by Nina Patel/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start visit' })).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: 'Continue visit' })[0] as HTMLElement);
    await screen.findByRole('heading', { level: 1, name: 'Visit' });
    expect(steps().getByRole('button', { name: /^Daily life/ })).toHaveTextContent('1 fall');
  }, 20_000);

  it("lets a nurse take the intake, but not the doctor's part or the signature", async () => {
    const { user } = await startVisit('nurse');
    await user.click(steps().getByRole('button', { name: /^Motor exam/ }));

    expect(screen.getByText('The doctor rates the motor exam.')).toBeInTheDocument();
    expect(screen.getByLabelText('Part III total')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Sign visit' })).not.toBeInTheDocument();

    await user.click(steps().getByRole('button', { name: /^Plan and note/ }));
    expect(screen.getByRole('textbox', { name: 'Plan' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: 'Visit note' })).toBeEnabled();
  });

  it('is finished and signed by the doctor after the nurse started it', async () => {
    const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';
    const user = userEvent.setup();
    const { router } = renderRoute(`/patients/${HELEN}`, { signedInAs: 'doctor' });
    expect(await screen.findByText(/started .+ by Nina Patel/)).toBeInTheDocument();

    await user.click(screen.getAllByRole('link', { name: 'Continue visit' })[0] as HTMLElement);
    await screen.findByRole('heading', { level: 1, name: 'Visit' });
    await user.click(screen.getByRole('button', { name: 'Sign visit' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${HELEN}`));
    expect(fakeVisitsDb.visits(HELEN)[0]).toMatchObject({
      status: 'signed',
      started_by_name: 'Nina Patel',
      signed_by_name: 'Dr Elena Ruiz',
      falls_since_last_visit: 1,
    });
  });

  it('can be discarded, after asking', async () => {
    const { user, router } = await startVisit('doctor');
    await user.click(screen.getByRole('button', { name: 'Discard visit' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Discard visit' }),
    );

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}`));
    expect(inProgress()).toBeUndefined();
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'visit.discarded' });
    expect(await screen.findByRole('button', { name: 'Start visit' })).toBeInTheDocument();
  });

  it("doesn't move on without ON or OFF", async () => {
    const { user } = await startVisit();
    await user.click(screen.getByRole('button', { name: 'Next: motor exam' }));

    expect(stepHeading()).toHaveTextContent('Visit');
    expect(
      screen.getByText('Say whether they were ON or OFF during the exam.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^ON/ })).toHaveFocus();
  });

  it('can be signed from any step, and opens the step with a problem', async () => {
    const { user } = await startVisit();
    await user.click(screen.getByRole('radio', { name: /^ON/ }));
    await user.click(steps().getByRole('button', { name: /^Motor exam/ }));
    await user.type(screen.getByLabelText('Part III total'), '140');
    await user.click(steps().getByRole('button', { name: /^Plan/ }));

    await user.click(screen.getByRole('button', { name: 'Sign visit' }));

    expect(stepHeading()).toHaveTextContent('Motor exam');
    expect(screen.getByText('Enter 0 to 132.')).toBeInTheDocument();
    expect(screen.getByLabelText('Part III total')).toHaveFocus();
    expect(
      steps().getByRole('button', { name: /^Motor exam, has something to fix/ }),
    ).toHaveAttribute('aria-current', 'step');
  });

  it('moves on a step with Enter, rather than signing', async () => {
    const { user } = await startVisit();
    await user.click(screen.getByRole('radio', { name: /^OFF/ }));
    await user.click(steps().getByRole('button', { name: /^Motor exam/ }));
    await user.type(screen.getByLabelText('Part III total'), '28{Enter}');

    expect(stepHeading()).toHaveTextContent('Daily life and falls');
    expect(inProgress()).toBeDefined();
  });

  it('lists what to fix on the review step', async () => {
    const { user } = await startVisit();
    await user.click(steps().getByRole('button', { name: /^Review and save/ }));

    await user.click(screen.getByRole('button', { name: 'Go to visit' }));
    expect(stepHeading()).toHaveTextContent('Visit');
  });

  it("says when a visit isn't open any more", async () => {
    const signed = fakeVisitsDb.visits(MARIA)[0]!;
    renderRoute(`/patients/${MARIA}/visits/${signed.id}`, { signedInAs: 'doctor' });
    expect(await screen.findByText('This visit is signed')).toBeInTheDocument();
  });
});

describe('Due today', () => {
  const dueToday = async () => within(await screen.findByRole('region', { name: /^Due today/ }));

  it('lists who the last visits booked for today, with how far each has got', async () => {
    renderRoute('/patients', { signedInAs: 'doctor' });
    const due = await dueToday();

    const rows = due.getAllByRole('link').map((link) => link.textContent);
    expect(rows).toEqual([
      'Daniel OkaforNot started',
      'Helen BrooksIn progress',
      'Thomas WeberNot started',
    ]);
  });

  it("shows a visit as in progress once it's started", async () => {
    const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
    const user = userEvent.setup();
    renderRoute(`/patients/${DANIEL}`, { signedInAs: 'nurse' });
    const start = await screen.findByRole('button', { name: 'Start visit' });
    await waitFor(() => expect(start).toBeEnabled());
    await user.click(start);
    await screen.findByRole('heading', { level: 1, name: 'Visit' });

    const due = await dueToday();
    await waitFor(() =>
      expect(due.getByRole('link', { name: /^Daniel Okafor/ })).toHaveTextContent('In progress'),
    );
  });

  it('steps aside while searching', async () => {
    const user = userEvent.setup();
    renderRoute('/patients', { signedInAs: 'doctor' });
    await dueToday();
    await user.type(screen.getByRole('searchbox', { name: 'Search patients by name' }), 'Maria');
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: /^Due today/ })).not.toBeInTheDocument(),
    );
  });
});

describe('Notes', () => {
  it("shows signed notes, addenda, and only the author's own drafts", async () => {
    await openPatient('doctor');
    const notes = within(await screen.findByRole('list', { name: 'Notes, newest first' }));

    expect(notes.getByText('Draft, only you can see it')).toBeInTheDocument();
    expect(notes.getByText(/Called Maria after her visit/)).toBeInTheDocument();
  });

  it("hides another clinician's draft", async () => {
    await openPatient('nurse');
    const notes = within(await screen.findByRole('list', { name: 'Notes, newest first' }));
    expect(notes.queryByText(/compare 4 and 5 doses/)).not.toBeInTheDocument();
    expect(
      notes.getAllByRole('listitem').filter((li) => li.closest('[aria-label="Addenda"]') === null),
    ).toHaveLength(2);
  });

  it('signs a new note straight away', async () => {
    const { user } = await openPatient('nurse');
    const section = region('Notes');
    await user.click(section.getByRole('radio', { name: 'Phone call' }));
    await user.type(section.getByLabelText('Note'), 'Rang to check on the fall. No injury.');
    await user.click(section.getByRole('button', { name: 'Sign note' }));

    const notes = within(section.getByRole('list', { name: 'Notes, newest first' }));
    expect(await notes.findByText('Rang to check on the fall. No injury.')).toBeInTheDocument();
    expect(section.getByLabelText('Note')).toHaveValue('');
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'note.signed' });
  });

  it('keeps a draft, edits it, then signs it after asking', async () => {
    const { user } = await openPatient('nurse');
    const section = region('Notes');
    await user.type(section.getByLabelText('Note'), 'Draft about Maria.');
    await user.click(section.getByRole('button', { name: 'Save draft' }));

    const draft = within(
      (
        await within(section.getByRole('list', { name: 'Notes, newest first' })).findByText(
          'Draft about Maria.',
        )
      ).closest('li') as HTMLElement,
    );
    await user.click(draft.getByRole('button', { name: 'Edit' }));
    await user.clear(draft.getByLabelText('Edit draft'));
    await user.type(draft.getByLabelText('Edit draft'), 'Draft about Maria, edited.');
    await user.click(draft.getByRole('button', { name: 'Save draft' }));
    // Saving swaps the editor back for the note, so wait for the note itself.
    await waitFor(() =>
      expect(section.getByText('Draft about Maria, edited.')).toBeInTheDocument(),
    );

    const edited = within(
      section.getByText('Draft about Maria, edited.').closest('li') as HTMLElement,
    );
    await user.click(edited.getByRole('button', { name: 'Sign' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sign note' }),
    );

    await waitFor(() =>
      expect(edited.queryByText('Draft, only you can see it')).not.toBeInTheDocument(),
    );
    expect(edited.getByRole('button', { name: 'Add addendum' })).toBeInTheDocument();
  });

  it('deletes a draft after asking', async () => {
    const { user } = await openPatient('doctor');
    const draft = within(
      (await screen.findByText(/compare 4 and 5 doses/)).closest('li') as HTMLElement,
    );
    await user.click(draft.getByRole('button', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete draft' }),
    );

    await waitFor(() =>
      expect(screen.queryByText(/compare 4 and 5 doses/)).not.toBeInTheDocument(),
    );
  });

  it('adds an addendum to a signed note', async () => {
    const { user } = await openPatient('nurse');
    const note = within(
      (await screen.findByText(/Maria asked whether she can take the 11 am tablet/)).closest(
        'li',
      ) as HTMLElement,
    );
    await user.click(note.getByRole('button', { name: 'Add addendum' }));
    await user.type(note.getByLabelText('Addendum'), 'Dr Ruiz says yes, up to 30 minutes early.');
    await user.click(note.getByRole('button', { name: 'Save addendum' }));

    await waitFor(() =>
      expect(screen.getByText('Dr Ruiz says yes, up to 30 minutes early.')).toBeInTheDocument(),
    );
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'note.addendum' });
  });

  it('asks for text before saving', async () => {
    const { user } = await openPatient('nurse');
    await user.click(region('Notes').getByRole('button', { name: 'Sign note' }));
    expect(region('Notes').getByText('Write the note first.')).toBeInTheDocument();
  });
});
