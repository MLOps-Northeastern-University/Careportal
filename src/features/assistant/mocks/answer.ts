import type { ProposedSchemas } from '@/api/schemas';

/*
 * The fake assistant: answers from one patient's data by topic, the way the
 * Backend's model is meant to, with a source for each part. A stand-in for the
 * model, so the pane can be built and tested; it says when it can't answer.
 */

type Source = ProposedSchemas['AssistantSource'];
type Visit = ProposedSchemas['Visit'];

export interface AnswerContext {
  firstName: string;
  prescription: readonly { name: string; dose: string; times: readonly string[] }[];
  summary: ProposedSchemas['MonitoringSummary'] | null;
  /** Newest first, signed or not; only signed visits are used. */
  visits: readonly Visit[];
  messages: readonly ProposedSchemas['Message'][];
}

const hours = (n: number) => `${Math.round(n * 10) / 10} h`;
const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;
const dayMonth = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

/** "07:00" → "7 am", "15:30" → "3:30 pm", as the portal writes times. */
const clock = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`;
};
const scheduleOf = (m: AnswerContext['prescription'][number]) =>
  `${m.name} ${m.dose} at ${m.times.map(clock).join(', ')}`;

const SUMMARY: Source = {
  kind: 'monitoring_summary',
  label: 'Watch, last 14 days',
  visit_id: null,
};
const TREND: Source = { kind: 'monitoring_trend', label: 'OFF time trend', visit_id: null };
const MEDICINES: Source = { kind: 'medicines', label: 'Medicines', visit_id: null };
const MESSAGES: Source = { kind: 'messages', label: 'Messages', visit_id: null };
const visitSource = (v: Visit): Source => ({
  kind: 'visit',
  label: `Visit, ${dayMonth(v.visited_at)}`,
  visit_id: v.id,
});

type Part = { text: string; sources: Source[] };
type Topic = { test: RegExp; answer: (ctx: AnswerContext) => Part | null };

const NO_WATCH = (ctx: AnswerContext): Part => ({
  text: `There isn't enough watch data for ${ctx.firstName} to say yet.`,
  sources: [],
});

const signed = (ctx: AnswerContext) => ctx.visits.filter((v) => v.status === 'signed');

/** Each topic a clinician might ask about, in the order they're answered. */
const TOPICS: Topic[] = [
  {
    test: /\b(changed|since|last visit|previous|plan)\b/i,
    answer: (ctx) => {
      const [last, before] = signed(ctx);
      if (!last) return { text: `${ctx.firstName} hasn't had a visit recorded yet.`, sources: [] };
      const parts = [
        `The last visit was ${dayMonth(last.visited_at)}, ${last.medication_state?.toUpperCase() ?? ''}.`,
      ];
      if (last.updrs_part3_total !== null) {
        parts.push(
          before?.updrs_part3_total != null
            ? `MDS-UPDRS Part III was ${last.updrs_part3_total}, from ${before.updrs_part3_total} at the visit before.`
            : `MDS-UPDRS Part III was ${last.updrs_part3_total}.`,
        );
      }
      if (last.plan) parts.push(`The plan then: "${last.plan}"`);
      const sources = [visitSource(last)];
      const s = ctx.summary;
      if (s?.off_hours_baseline != null && s.off_hours_per_day != null) {
        const change = s.off_hours_per_day - s.off_hours_baseline;
        parts.push(
          `Since then the watch has OFF time at ${hours(s.off_hours_per_day)} a day, ${change >= 0 ? 'up' : 'down'} ${hours(Math.abs(change))} on the first week.`,
        );
        sources.push(SUMMARY);
      }
      return { text: parts.join(' '), sources };
    },
  },
  {
    test: /\b(off|wearing|wear(s|ing)? off|fluctuat)/i,
    answer: (ctx) => {
      const s = ctx.summary;
      if (s?.off_hours_per_day == null) return NO_WATCH(ctx);
      const baseline =
        s.off_hours_baseline === null
          ? ' There isn’t a first-week baseline to compare with yet.'
          : ` In the first week it was ${hours(s.off_hours_baseline)}, so it's ${s.off_hours_per_day >= s.off_hours_baseline ? 'up' : 'down'} ${hours(Math.abs(s.off_hours_per_day - s.off_hours_baseline))}.`;
      return {
        text: `OFF time averages ${hours(s.off_hours_per_day)} a day over the last ${s.period_days} days.${baseline}`,
        sources: [SUMMARY, TREND],
      };
    },
  },
  {
    test: /\bdyskinesia/i,
    answer: (ctx) => {
      const s = ctx.summary;
      if (s?.dyskinesia_hours_per_day == null) return NO_WATCH(ctx);
      const last = signed(ctx)[0];
      const exam =
        last?.dyskinesia_during_exam && last.dyskinesia_during_exam !== 'none'
          ? ` At the last visit it was ${last.dyskinesia_during_exam === 'interfered' ? 'bad enough to interfere with the exam' : 'present during the exam'}.`
          : '';
      return {
        text: `The watch estimates dyskinesia at ${hours(s.dyskinesia_hours_per_day)} a day over the last ${s.period_days} days.${exam}`,
        sources: last && exam ? [SUMMARY, visitSource(last)] : [SUMMARY],
      };
    },
  },
  {
    test: /\b(dose|doses|adherence|missed|taking|on time|schedule)/i,
    answer: (ctx) => {
      const s = ctx.summary;
      if (s?.dose_adherence == null) return NO_WATCH(ctx);
      const schedule = ctx.prescription.map(scheduleOf).join('; ');
      return {
        text: `${percent(s.dose_adherence)} of doses were logged within an hour of schedule over the last ${s.period_days} days.${schedule ? ` The schedule: ${schedule}.` : ''}`,
        sources: [SUMMARY, MEDICINES],
      };
    },
  },
  {
    test: /\b(fall|falls|fell|blood pressure|bp|dizz|orthostatic|freez)/i,
    answer: (ctx) => {
      const last = signed(ctx)[0];
      if (!last) return { text: 'No visit has recorded falls or blood pressure yet.', sources: [] };
      const parts: string[] = [];
      if (last.falls_since_last_visit !== null) {
        parts.push(
          `${last.falls_since_last_visit === 0 ? 'No falls' : last.falls_since_last_visit === 1 ? 'One fall' : `${last.falls_since_last_visit} falls`} reported at the visit on ${dayMonth(last.visited_at)}${last.freezing_of_gait ? ', with freezing of gait' : ''}.`,
        );
      }
      if (last.bp_lying && last.bp_standing) {
        const sys = last.bp_lying.systolic - last.bp_standing.systolic;
        const dia = last.bp_lying.diastolic - last.bp_standing.diastolic;
        parts.push(
          `Blood pressure dropped ${sys}/${dia} on standing${sys >= 20 || dia >= 10 ? ', which meets orthostatic hypotension' : ''}.`,
        );
      }
      if (parts.length === 0) parts.push('The last visit didn’t record falls or blood pressure.');
      return { text: parts.join(' '), sources: [visitSource(last)] };
    },
  },
  {
    test: /\b(watch|worn|wearing the|sync)/i,
    answer: (ctx) => {
      const s = ctx.summary;
      if (s?.wear_time == null) return NO_WATCH(ctx);
      return {
        text: `The watch was worn ${percent(s.wear_time)} of waking hours over the last ${s.period_days} days, on the ${s.watch_wrist} wrist.${s.last_synced_at ? ` It last synced ${dayMonth(s.last_synced_at)}.` : ''}`,
        sources: [SUMMARY],
      };
    },
  },
  {
    test: /\b(medicine|medicines|medication|prescri|levodopa|tablet)/i,
    answer: (ctx) => ({
      text: ctx.prescription.length
        ? `Current medicines: ${ctx.prescription.map(scheduleOf).join('; ')}.`
        : 'No medicines are recorded.',
      sources: [MEDICINES],
    }),
  },
  {
    test: /\b(message|messages|asked|said|wrote|told)/i,
    answer: (ctx) => {
      const fromPatient = ctx.messages.filter((m) => m.sender === 'patient' && m.body);
      const latest = fromPatient.at(-1);
      if (!latest) return { text: `${ctx.firstName} hasn't sent any messages.`, sources: [] };
      return {
        text: `Their latest message, ${dayMonth(latest.sent_at)}: "${latest.body}"`,
        sources: [MESSAGES],
      };
    },
  },
];

const CAN_ANSWER =
  'OFF time, dyskinesia, doses, watch wear, falls and blood pressure, medicines, the last visit, and messages';

/** An answer from the patient's data, or a plain "I can't" with what it can answer. */
export function answerQuestion(
  question: string,
  ctx: AnswerContext,
): ProposedSchemas['AssistantAnswer'] {
  const parts = TOPICS.filter((t) => t.test.test(question))
    .slice(0, 2)
    .map((t) => t.answer(ctx))
    .filter((p): p is Part => p !== null);
  if (parts.length === 0) {
    return {
      answer: `I can't answer that from ${ctx.firstName}'s data. I can help with ${CAN_ANSWER}.`,
      sources: [],
    };
  }
  const sources = parts
    .flatMap((p) => p.sources)
    .filter(
      (s, i, all) => all.findIndex((o) => o.kind === s.kind && o.visit_id === s.visit_id) === i,
    );
  return { answer: parts.map((p) => p.text).join('\n\n'), sources };
}
