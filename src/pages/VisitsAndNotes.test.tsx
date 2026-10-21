import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenSource } from '@/api/accessToken';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { recordVisit } from '@/features/visits/api/visitsApi';
import { fakeVisitsDb } from '@/features/visits/mocks/fakeVisits';
import { fakeAccountsDb, fakeIdToken } from '@/mocks/fakeAccounts';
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
        /Clinician 3 \(Moderate\) · watch \d\.\d/,
      ),
    );
    expect(latest.getByText('The watch agrees with the clinician.')).toBeInTheDocument();
    expect(latest.getByText('24/8 · orthostatic hypotension')).toBeInTheDocument();
    expect(latest.getByText(/Consider a fifth daily dose/)).toBeInTheDocument();
  });

  it('lets doctors record visits, and tells nurses who does', async () => {
    await openPatient('nurse');
    expect(region('Visits').getByText(/Doctors record visits\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Record visit' })).not.toBeInTheDocument();
  });

  it('refuses a nurse at the API too', async () => {
    setAccessTokenSource(() => Promise.resolve(fakeIdToken('fake-staff-nurse')));
    await expect(
      recordVisit(MARIA, {
        visitedAt: new Date(),
        setting: 'clinic',
        medicationState: 'on',
        lastDoseAt: null,
        updrsPart3Total: null,
        restTremorScore: null,
        dyskinesiaDuringExam: null,
        offHoursPerDay: null,
        dyskinesiaHoursPerDay: null,
        hoehnYahr: null,
        fallsSinceLastVisit: null,
        freezingOfGait: null,
        bpLying: null,
        bpStanding: null,
        screening: {
          mood: 'not_asked',
          psychosis: 'not_asked',
          impulse_control: 'not_asked',
          sleep: 'not_asked',
          cognition: 'not_asked',
        },
        mocaScore: null,
        exerciseAdvised: false,
        referrals: [],
        plan: '',
        nextVisitOn: null,
      }),
    ).rejects.toMatchObject({ status: 403, message: 'Only doctors can record clinical ratings.' });
  });
});

describe('Recording a visit', () => {
  async function openForm() {
    const user = userEvent.setup();
    const view = renderRoute(`/patients/${MARIA}/visits/new`, { signedInAs: 'doctor' });
    await screen.findByRole('heading', { level: 1, name: 'Record visit' });
    return { user, ...view };
  }
  const stepHeading = () =>
    within(screen.getByRole('form', { name: 'Visit for Maria Alvarez' })).getByRole('heading', {
      level: 2,
    });
  const steps = () => within(screen.getByRole('navigation', { name: 'Visit steps' }));

  // Types into a dozen fields one key at a time, so it needs more than the default 5 seconds.
  it('goes through the visit a step at a time, shows it before saving, and saves it', async () => {
    const { user, router } = await openForm();
    expect(stepHeading()).toHaveTextContent('Visit');

    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-10-21' } });
    fireEvent.change(screen.getByLabelText('Time of the exam'), { target: { value: '14:30' } });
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
    await user.click(screen.getByRole('button', { name: 'Next: plan' }));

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
    expect(screen.getByText('Move to five doses a day.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${MARIA}`));
    const last = within(
      await screen.findByRole('region', {
        name: /^Last visit · 21 Oct, in clinic, OFF · Dr Elena Ruiz/,
      }),
    );
    expect(last.getByText('30 OFF')).toBeInTheDocument();
    expect(last.getByText('Was 32 OFF, 19 Oct')).toBeInTheDocument();
    expect(fakeVisitsDb.visits(MARIA)[0]).toMatchObject({
      updrs_part3_total: 30,
      rest_tremor_score: 2,
      hoehn_yahr: 2,
      referrals: ['physiotherapy'],
      next_visit_on: '2027-01-21',
      clinician_name: 'Dr Elena Ruiz',
    });
    expect(fakeAudit.all()[0]).toMatchObject({ action: 'visit.recorded', patient_id: MARIA });
  }, 20_000);

  it("doesn't move on without ON or OFF", async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole('button', { name: 'Next: motor exam' }));

    expect(stepHeading()).toHaveTextContent('Visit');
    expect(
      screen.getByText('Say whether they were ON or OFF during the exam.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /^ON/ })).toHaveFocus();
  });

  it('can be saved from any step, and opens the step with a problem', async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole('radio', { name: /^ON/ }));
    await user.click(steps().getByRole('button', { name: /^Motor exam/ }));
    await user.type(screen.getByLabelText('Part III total'), '140');
    await user.click(steps().getByRole('button', { name: /^Plan/ }));

    await user.click(screen.getByRole('button', { name: 'Save visit' }));

    expect(stepHeading()).toHaveTextContent('Motor exam');
    expect(screen.getByText('Enter 0 to 132.')).toBeInTheDocument();
    expect(screen.getByLabelText('Part III total')).toHaveFocus();
    expect(
      steps().getByRole('button', { name: /^Motor exam, has something to fix/ }),
    ).toHaveAttribute('aria-current', 'step');
  });

  it('moves on a step with Enter, rather than saving', async () => {
    const { user } = await openForm();
    await user.click(screen.getByRole('radio', { name: /^OFF/ }));
    await user.click(steps().getByRole('button', { name: /^Motor exam/ }));
    await user.type(screen.getByLabelText('Part III total'), '28{Enter}');

    expect(stepHeading()).toHaveTextContent('Daily life and falls');
    expect(fakeVisitsDb.visits(MARIA)).toHaveLength(2);
  });

  it('lists what to fix on the review step', async () => {
    const { user } = await openForm();
    await user.click(steps().getByRole('button', { name: /^Review and save/ }));

    await user.click(screen.getByRole('button', { name: 'Go to visit' }));
    expect(stepHeading()).toHaveTextContent('Visit');
  });

  it('is for doctors only', async () => {
    renderRoute(`/patients/${MARIA}/visits/new`, { signedInAs: 'nurse' });
    expect(await screen.findByText('Doctors record visits')).toBeInTheDocument();
  });
});

describe('Notes', () => {
  it("shows signed notes, addenda, and only the author's own drafts", async () => {
    await openPatient('doctor');
    const notes = within(await screen.findByRole('list', { name: 'Notes, newest first' }));

    expect(notes.getByText('Draft, only you can see it')).toBeInTheDocument();
    expect(notes.getByText(/Called Maria: the dizziness is better/)).toBeInTheDocument();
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
