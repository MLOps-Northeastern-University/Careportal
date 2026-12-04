import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { addDays } from '@/features/monitoring/model/days';
import { monitoringProfile } from '@/features/monitoring/mocks/profiles';
import { monitoringRange, simulateDay } from '@/features/monitoring/mocks/simulate';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { requireClinician } from '@/mocks/auth';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid } from '@/mocks/validation';

/*
 * The fake GET /v1/staff/check-ins: the check-ins on each patient's simulated days (the same
 * ones their timeline shows), the last two days of each, newest first.
 */

const HOUR_MS = 60 * 60 * 1000;

const QUESTIONS = {
  kinesia:
    'Think of the last full hour (for example 2 to 3 pm if it is now 3:20). How was your movement?',
  tremor: 'Any shaking (tremor) in that hour?',
  freezing: 'Did your feet feel stuck to the floor (freezing) in that hour?',
  fall: 'Did you fall in that hour?',
};

const KINESIA_OPTIONS: Record<number, string> = {
  [-3]: 'Severe akinesia (could hardly move)',
  [-2]: 'Discomforting akinesia (stiff and slow)',
  [-1]: 'Slight akinesia (a little stiff or slow)',
  0: 'Good',
  1: 'Slight dyskinesia (a little extra movement)',
  2: 'Discomforting dyskinesia (extra movement that bothered me)',
  3: "Severe dyskinesia (extra movement I couldn't control)",
};

/** A stable id, shaped like a UUID, from a string. */
function fakeId(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995) >>> 0;
  }
  const hex = (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).repeat(2);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function average(values: (number | null | undefined)[]): number | null {
  const known = values.filter((v): v is number => typeof v === 'number');
  return known.length
    ? Math.round((known.reduce((s, v) => s + v, 0) / known.length) * 1000) / 1000
    : null;
}

export function fakeAnsweredCheckIns(now: Date): BackendSchemas['AnsweredCheckIn'][] {
  const rows: BackendSchemas['AnsweredCheckIn'][] = [];
  for (const patient of fakePatientsDb.all()) {
    const range = monitoringRange(patient, now);
    if (!range) continue;
    const profile = monitoringProfile(patient.id);
    for (const day of [addDays(range.lastDay, -1), range.lastDay]) {
      if (day < range.firstDay) continue;
      const simulated = simulateDay(patient, profile, range, day);
      for (const checkIn of simulated.check_ins) {
        if (!checkIn.answered_at) continue;
        const answeredAt = new Date(checkIn.answered_at);
        // About the last full hour, as the kinesia question asks.
        const periodStart = new Date(
          Math.floor(answeredAt.getTime() / HOUR_MS) * HOUR_MS - HOUR_MS,
        );
        const inHour = simulated.symptoms.filter((s) => {
          const start = Date.parse(s.start);
          return start >= periodStart.getTime() && start < periodStart.getTime() + HOUR_MS;
        });
        const id = fakeId(`${patient.id}:${checkIn.answered_at}`);
        // Now and then a fall or freezing, so the notifications show one.
        const fell = parseInt(id.slice(0, 2), 16) < 10;
        const froze = parseInt(id.slice(2, 4), 16) < 30;
        const kinesia = checkIn.kinesia ?? null;
        const tremor = checkIn.tremor ?? null;
        rows.push({
          id,
          patient_id: patient.id,
          patient_name: patient.full_name,
          answered_at: checkIn.answered_at,
          period_start: periodStart.toISOString(),
          trigger: checkIn.requested_at === checkIn.answered_at ? 'patient' : 'prompt',
          kinesia,
          tremor,
          asleep: checkIn.asleep ?? false,
          answers: [
            ...(kinesia === null
              ? []
              : [
                  {
                    id: 'kinesia',
                    question: QUESTIONS.kinesia,
                    answer: KINESIA_OPTIONS[kinesia] ?? 'Good',
                  },
                ]),
            ...(tremor === null
              ? []
              : [
                  {
                    id: 'tremor',
                    question: QUESTIONS.tremor,
                    answer: ['None', 'Slight', 'Severe'][tremor] ?? 'None',
                  },
                ]),
            { id: 'freezing', question: QUESTIONS.freezing, answer: froze ? 'Yes' : 'No' },
            { id: 'fall', question: QUESTIONS.fall, answer: fell ? 'Yes' : 'No' },
          ],
          model_p_off: average(inHour.map((s) => s.p_off)),
          model_tremor_score: average(inHour.map((s) => s.tremor_score)),
          model_p_dyskinetic: average(inHour.map((s) => s.p_dyskinetic)),
        });
      }
    }
  }
  return rows.sort((a, b) => Date.parse(b.answered_at) - Date.parse(a.answered_at));
}

const getCheckIns = http.get(apiUrl('/v1/staff/check-ins'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;
  const url = new URL(request.url);
  const patientId = url.searchParams.get('patient_id');
  const limit = Number(url.searchParams.get('limit') ?? 30);
  let rows = fakeAnsweredCheckIns(new Date());
  if (patientId) {
    const badId = invalidUuid(patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(patientId)) return apiError(404, 'No patient with this ID.');
    rows = rows.filter((row) => row.patient_id === patientId);
  } else {
    // The notifications leave archived patients out; their own page still lists theirs.
    rows = rows.filter((row) => !fakePatientsDb.find(row.patient_id)?.archived_at);
  }
  return HttpResponse.json(rows.slice(0, limit));
});

export const checkInHandlers = [getCheckIns];
