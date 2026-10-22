import { describe, expect, it } from 'vitest';
import type { ProposedSchemas } from '@/api/schemas';
import { answerQuestion, type AnswerContext } from './answer';

const summary: ProposedSchemas['MonitoringSummary'] = {
  period_days: 14,
  off_hours_per_day: 3.5,
  off_hours_baseline: 2.2,
  dyskinesia_hours_per_day: 0.7,
  dose_adherence: 0.86,
  wear_time: 0.92,
  watch_wrist: 'right',
  last_synced_at: '2026-10-21T14:55:00Z',
  timezone: 'UTC',
  first_day: '2026-09-29',
  last_day: '2026-10-21',
};

const visit = (fields: Partial<ProposedSchemas['Visit']>): ProposedSchemas['Visit'] =>
  ({
    id: 'd4000000-0000-4000-8000-000000000001',
    visited_at: '2026-10-19T10:40:00Z',
    status: 'signed',
    medication_state: 'off',
    updrs_part3_total: null,
    plan: '',
    falls_since_last_visit: null,
    freezing_of_gait: null,
    bp_lying: null,
    bp_standing: null,
    dyskinesia_during_exam: null,
    ...fields,
  }) as ProposedSchemas['Visit'];

const ctx: AnswerContext = {
  firstName: 'Maria',
  prescription: [{ name: 'Levodopa/Carbidopa', dose: '100/25 mg', times: ['07:00', '15:30'] }],
  summary,
  visits: [
    visit({
      updrs_part3_total: 32,
      plan: 'Consider a fifth daily dose.',
      falls_since_last_visit: 1,
      bp_lying: { systolic: 128, diastolic: 78 },
      bp_standing: { systolic: 104, diastolic: 70 },
    }),
    visit({
      id: 'd4000000-0000-4000-8000-000000000002',
      visited_at: '2026-09-29T09:30:00Z',
      updrs_part3_total: 24,
    }),
  ],
  messages: [],
};

describe('the fake assistant', () => {
  it('answers what changed since the last visit, from the visits and the watch', () => {
    const { answer, sources } = answerQuestion('What changed since the last visit?', ctx);
    expect(answer).toContain('MDS-UPDRS Part III was 32, from 24 at the visit before.');
    expect(answer).toContain('The plan then: "Consider a fifth daily dose."');
    expect(answer).toContain('OFF time at 3.5 h a day, up 1.3 h on the first week.');
    expect(sources.map((s) => s.label)).toEqual(['Visit, 19 Oct', 'Watch, last 14 days']);
  });

  it('answers about doses, with the schedule as the portal writes it', () => {
    expect(answerQuestion('Is she taking her doses on time?', ctx).answer).toBe(
      '86% of doses were logged within an hour of schedule over the last 14 days. The schedule: Levodopa/Carbidopa 100/25 mg at 7 am, 3:30 pm.',
    );
  });

  it('flags orthostatic hypotension from the last visit', () => {
    expect(answerQuestion('Any falls or dizziness?', ctx).answer).toBe(
      'One fall reported at the visit on 19 Oct. Blood pressure dropped 24/8 on standing, which meets orthostatic hypotension.',
    );
  });

  it("says when there isn't the data to answer", () => {
    expect(answerQuestion('How is the OFF time?', { ...ctx, summary: null })).toEqual({
      answer: "There isn't enough watch data for Maria to say yet.",
      sources: [],
    });
  });

  it("says what it can answer when it can't", () => {
    const { answer, sources } = answerQuestion('What is her favourite colour?', ctx);
    expect(answer).toMatch(/^I can't answer that from Maria's data\. I can help with OFF time/);
    expect(sources).toEqual([]);
  });
});
