import { http, HttpResponse } from 'msw/http';
import { fakeMessagesDb, toWire } from '@/features/messages/mocks/fakeMessages';
import { monitoringProfile } from '@/features/monitoring/mocks/profiles';
import { monitoringRange, simulateSummary } from '@/features/monitoring/mocks/simulate';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { fakeVisitsDb } from '@/features/visits/mocks/fakeVisits';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { answerQuestion } from './answer';

/* The fake assistant endpoint, as proposed in openapi/proposed.json. */

const askAssistant = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/assistant/questions'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = await readJson(request);
    const check = new IssueList();
    if (check.object(body, [])) check.string(body.question, ['question'], { min: 1, max: 500 });
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, 'No patient with this ID.');
    const now = new Date();
    const range = monitoringRange(patient, now);

    const answer = answerQuestion(String((body as { question: string }).question), {
      firstName: patient.full_name.split(' ')[0] ?? patient.full_name,
      prescription: patient.prescription,
      summary: range ? simulateSummary(patient, monitoringProfile(patient.id), range, now) : null,
      visits: fakeVisitsDb.visits(patient.id),
      messages: fakeMessagesDb.thread(patient.id).map(toWire),
    });
    // Who asked about whom, never what: the question may hold anything.
    fakeAudit.record(staff, 'assistant.asked', { patientId: patient.id });
    return HttpResponse.json(answer);
  },
);

export const assistantHandlers = [askAssistant];
