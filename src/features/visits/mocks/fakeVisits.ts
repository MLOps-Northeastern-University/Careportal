import type { ProposedSchemas } from '@/api/schemas';

/*
 * The fake Backend's visits and notes, by patient. In memory, seeded relative to
 * now, so the follow-up visit is always two days ago. Synthetic, matching each
 * patient's story elsewhere: Maria's wearing-off and dizziness on standing, Daniel's
 * dyskinesia, Thomas's missing watch data. Daniel, Helen and Thomas are due today,
 * and Helen's visit has started: the nurse has taken her blood pressure.
 */

type Visit = ProposedSchemas['Visit'];
type Note = ProposedSchemas['Note'];

const DAY_MS = 24 * 60 * 60 * 1000;
const DOCTOR = { uid: 'fake-staff-doctor', name: 'Dr Elena Ruiz' };
const NURSE = { uid: 'fake-staff-nurse', name: 'Nina Patel' };

const MARIA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e01';
const DANIEL = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e02';
const HELEN = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e03';
const THOMAS = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e04';
const RAJESH = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e05';
const ANA = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e06';
const WALTER = '7f3c2a1e-4b6d-4c8a-9e1f-0a1b2c3d4e09';

const NO_CONCERNS: Visit['screening'] = {
  mood: 'no_concern',
  psychosis: 'no_concern',
  impulse_control: 'no_concern',
  sleep: 'no_concern',
  cognition: 'no_concern',
};

function seed(now: Date) {
  /** A moment `days` days ago at a local clock time, like the fake patient's day. */
  const at = (days: number, hours: number, minutes = 0) => {
    const d = new Date(now.getTime() - days * DAY_MS);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hours, minutes).toISOString();
  };
  const day = (days: number) => at(-days, 12).slice(0, 10);
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const later = (iso: string, minutes: number) =>
    new Date(Date.parse(iso) + minutes * 60_000).toISOString();
  let n = 0;
  const id = (prefix: string) => `${prefix}-0000-4000-8000-${String(++n).padStart(12, '0')}`;

  const visit = (fields: Partial<Visit> & Pick<Visit, 'visited_at'>): Visit => ({
    id: id('d4000000'),
    setting: 'clinic',
    medication_state: 'on',
    last_dose_at: null,
    updrs_part3_total: null,
    rest_tremor_score: null,
    dyskinesia_during_exam: null,
    off_hours_per_day: null,
    dyskinesia_hours_per_day: null,
    hoehn_yahr: null,
    falls_since_last_visit: null,
    freezing_of_gait: null,
    bp_lying: null,
    bp_standing: null,
    screening: NO_CONCERNS,
    moca_score: null,
    exercise_advised: false,
    referrals: [],
    plan: '',
    next_visit_on: null,
    note: '',
    status: 'signed',
    started_at: fields.visited_at,
    started_by_name: NURSE.name,
    signed_at: later(fields.visited_at, 40),
    signed_by_name: DOCTOR.name,
    ...fields,
  });

  const baseline = (days: number, extra: Partial<Visit>) =>
    visit({
      visited_at: at(days, 9, 30),
      last_dose_at: at(days, 7, 0),
      plan: 'Start home monitoring with the watch. Continue current medicines.',
      exercise_advised: true,
      ...extra,
    });

  const visits = new Map<string, Visit[]>([
    [
      MARIA,
      [
        visit({
          visited_at: at(2, 10, 40),
          setting: 'video',
          medication_state: 'off',
          last_dose_at: at(2, 7, 5),
          updrs_part3_total: 32,
          rest_tremor_score: 3,
          dyskinesia_during_exam: 'none',
          off_hours_per_day: 3.5,
          dyskinesia_hours_per_day: 0.7,
          hoehn_yahr: 2,
          falls_since_last_visit: 1,
          freezing_of_gait: true,
          bp_lying: { systolic: 128, diastolic: 78 },
          bp_standing: { systolic: 104, diastolic: 70 },
          screening: { ...NO_CONCERNS, sleep: 'concern', cognition: 'not_asked' },
          exercise_advised: true,
          plan: 'Wearing off about an hour before each dose, as the watch shows. Consider a fifth daily dose; review with the watch data at the next visit. Fluids and rising slowly for the drop in blood pressure on standing.',
          next_visit_on: day(3),
          started_by_name: DOCTOR.name,
          note: 'Follow-up by video, OFF before the 11 am dose. Wearing-off about an hour before each dose, matching the watch: OFF time up 1.3 h a day on her first week. Light-headed on standing; drop of 24/8 on standing. One fall at home, no injury.',
        }),
        baseline(22, {
          updrs_part3_total: 24,
          rest_tremor_score: 1,
          dyskinesia_during_exam: 'none',
          off_hours_per_day: 2,
          dyskinesia_hours_per_day: 0.5,
          hoehn_yahr: 2,
          falls_since_last_visit: 0,
          freezing_of_gait: false,
          bp_lying: { systolic: 132, diastolic: 80 },
          bp_standing: { systolic: 126, diastolic: 78 },
          screening: { ...NO_CONCERNS, sleep: 'concern' },
          moca_score: 27,
          referrals: ['physiotherapy'],
          next_visit_on: day(3),
        }),
      ],
    ],
    [
      DANIEL,
      [
        baseline(26, {
          updrs_part3_total: 18,
          rest_tremor_score: 0,
          dyskinesia_during_exam: 'interfered',
          off_hours_per_day: 1.5,
          dyskinesia_hours_per_day: 3,
          hoehn_yahr: 2.5,
          falls_since_last_visit: 0,
          freezing_of_gait: false,
          bp_lying: { systolic: 138, diastolic: 84 },
          bp_standing: { systolic: 134, diastolic: 82 },
          moca_score: 28,
          plan: 'Peak-dose dyskinesia most afternoons. Monitor with the watch before changing doses.',
          next_visit_on: day(0),
          note: 'Baseline visit. Dyskinesia interfered with the exam. Watch monitoring started to see when it peaks before changing doses.',
        }),
      ],
    ],
    [
      HELEN,
      [
        // Today's visit: the nurse has done the intake; the doctor's part is still to come.
        visit({
          visited_at: minutesAgo(25),
          status: 'in_progress',
          medication_state: 'on',
          falls_since_last_visit: 1,
          bp_lying: { systolic: 134, diastolic: 82 },
          bp_standing: { systolic: 126, diastolic: 78 },
          screening: { ...NO_CONCERNS, cognition: 'not_asked' },
          started_by_name: NURSE.name,
          signed_at: null,
          signed_by_name: null,
          note: 'Daughter with her. One fall getting out of bed at night.',
        }),
        baseline(29, {
          next_visit_on: day(0),
          updrs_part3_total: 27,
          rest_tremor_score: 2,
          dyskinesia_during_exam: 'none',
          hoehn_yahr: 2.5,
          falls_since_last_visit: 2,
          freezing_of_gait: false,
          screening: { ...NO_CONCERNS, mood: 'concern' },
          moca_score: 24,
          referrals: ['occupational_therapy'],
        }),
      ],
    ],
    [
      THOMAS,
      [
        baseline(33, {
          updrs_part3_total: 21,
          rest_tremor_score: 1,
          hoehn_yahr: 2,
          next_visit_on: day(0),
        }),
      ],
    ],
    [RAJESH, [baseline(36, { updrs_part3_total: 15, rest_tremor_score: 1, hoehn_yahr: 1.5 })]],
    [ANA, [baseline(38, { updrs_part3_total: 12, rest_tremor_score: 0, hoehn_yahr: 1 })]],
    [WALTER, [baseline(80, { updrs_part3_total: 20, rest_tremor_score: 1, hoehn_yahr: 2 })]],
  ]);

  const note = (fields: Partial<Note> & Pick<Note, 'body' | 'created_at'>): Note => ({
    id: id('e5000000'),
    kind: 'general',
    author_uid: NURSE.uid,
    author_name: NURSE.name,
    author_role: 'nurse',
    updated_at: fields.created_at,
    signed_at: fields.created_at,
    addenda: [],
    ...fields,
  });

  const notes = new Map<string, Note[]>([
    [
      MARIA,
      [
        note({
          kind: 'general',
          author_uid: DOCTOR.uid,
          author_name: DOCTOR.name,
          author_role: 'doctor',
          body: 'For the next visit: compare 4 and 5 doses a day against the dose response chart before deciding.',
          created_at: at(1, 17, 10),
          signed_at: null,
        }),
        note({
          kind: 'phone',
          body: 'Maria asked whether she can take the 11 am tablet earlier when stiff. Passed to Dr Ruiz; told her to keep to the schedule until then.',
          created_at: at(0, 9, 20),
        }),
        note({
          kind: 'phone',
          body: 'Called Maria after her visit: the dizziness on standing is better with more to drink.',
          created_at: at(1, 14, 0),
          addenda: [
            {
              id: id('f6000000'),
              body: 'Dr Ruiz has seen this; no change to the plan.',
              author_name: NURSE.name,
              created_at: at(1, 16, 30),
            },
          ],
        }),
      ],
    ],
    [
      HELEN,
      [
        note({
          body: "Helen's daughter now sets her phone reminders for the 2 pm dose.",
          created_at: at(5, 15, 30),
        }),
      ],
    ],
  ]);

  return { visits, notes };
}

let data = seed(new Date());

export const fakeVisitsDb = {
  visits: (patientId: string): readonly Visit[] => data.visits.get(patientId) ?? [],

  visit: (patientId: string, visitId: string) =>
    fakeVisitsDb.visits(patientId).find((v) => v.id === visitId),

  /** Adds or replaces a visit, keeping them newest first. */
  putVisit(patientId: string, visit: Visit): void {
    const others = fakeVisitsDb.visits(patientId).filter((v) => v.id !== visit.id);
    data.visits.set(
      patientId,
      [visit, ...others].sort((a, b) => b.visited_at.localeCompare(a.visited_at)),
    );
  },

  removeVisit(patientId: string, visitId: string): void {
    data.visits.set(
      patientId,
      fakeVisitsDb.visits(patientId).filter((v) => v.id !== visitId),
    );
  },

  notes: (patientId: string): readonly Note[] => data.notes.get(patientId) ?? [],

  note: (patientId: string, noteId: string) =>
    fakeVisitsDb.notes(patientId).find((n) => n.id === noteId),

  putNote(patientId: string, note: Note): void {
    const others = fakeVisitsDb.notes(patientId).filter((n) => n.id !== note.id);
    data.notes.set(
      patientId,
      [note, ...others].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    );
  },

  removeNote(patientId: string, noteId: string): void {
    data.notes.set(
      patientId,
      fakeVisitsDb.notes(patientId).filter((n) => n.id !== noteId),
    );
  },

  reset(): void {
    data = seed(new Date());
  },
};
