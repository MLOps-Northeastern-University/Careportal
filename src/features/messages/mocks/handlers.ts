import { http, HttpResponse } from 'msw/http';
import type { BackendSchemas } from '@/api/schemas';
import { fakePatientsDb } from '@/features/patients/mocks/fakeDb';
import { requireClinician } from '@/mocks/auth';
import { fakeAudit } from '@/mocks/fakeAudit';
import { apiError, apiUrl, fakeLatency } from '@/mocks/http';
import { invalidUuid, IssueList, readJson, validationFailed } from '@/mocks/validation';
import { fakeMessagesDb, toWire } from './fakeMessages';

/* The fake messaging endpoints, as in openapi/backend.json. */

const NOT_FOUND = 'No patient with this ID.';

/** Why the app can't receive a message for this patient, or null if it can. */
function cannotMessage(status: string): string | null {
  if (status === 'pending')
    return "This patient hasn't enrolled yet, so the app can't receive messages.";
  if (status === 'ended') return 'Monitoring has ended, so the app no longer receives messages.';
  return null;
}

const getInbox = http.get(apiUrl('/v1/staff/inbox'), async ({ request }) => {
  await fakeLatency();
  const staff = requireClinician(request);
  if (staff instanceof Response) return staff;

  const conversations: BackendSchemas['ConversationSummary'][] = [];
  for (const patientId of fakeMessagesDb.patientsWithMessages()) {
    const patient = fakePatientsDb.find(patientId);
    const thread = fakeMessagesDb.thread(patientId);
    const last = thread.at(-1);
    // Archived patients are left out of the inbox.
    if (!patient || patient.archived_at || !last) continue;
    conversations.push({
      patient_id: patientId,
      patient_name: patient.full_name,
      unread_count: thread.filter((m) => m.sender === 'patient' && !m.read).length,
      last_message: toWire(last),
    });
  }
  // Waiting for an answer first, then the most recent.
  conversations.sort(
    (a, b) =>
      Number(b.unread_count > 0) - Number(a.unread_count > 0) ||
      b.last_message.sent_at.localeCompare(a.last_message.sent_at),
  );
  const body: BackendSchemas['Inbox'] = { conversations };
  return HttpResponse.json(body);
});

const getThread = http.get<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/messages'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);

    const body: BackendSchemas['MessageThread'] = {
      patient_id: patient.id,
      can_message: cannotMessage(patient.status) === null,
      messages: fakeMessagesDb.thread(patient.id).map(toWire),
    };
    return HttpResponse.json(body);
  },
);

const sendMessage = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/messages'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;

    const body = (await readJson(request)) as Partial<BackendSchemas['NewMessage']> | null;
    const check = new IssueList();
    check.string(body?.body, ['body'], { min: 1, max: 1000 });
    if (check.issues.length > 0) return validationFailed(check.issues);

    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    const refusal = cannotMessage(patient.status);
    if (refusal) return apiError(409, refusal);

    const saved = fakeMessagesDb.add(patient.id, {
      sender: 'staff',
      sender_name: staff.displayName,
      kind: 'text',
      body: body?.body ?? '',
      sent_at: new Date().toISOString(),
      answered_at: null,
    });
    fakeAudit.record(staff, 'message.sent', { patientId: patient.id });
    return HttpResponse.json(toWire(saved), { status: 201 });
  },
);

const markRead = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/messages/read'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    if (!fakePatientsDb.find(params.patientId)) return apiError(404, NOT_FOUND);

    fakeMessagesDb.markRead(params.patientId);
    const body: BackendSchemas['MessagesRead'] = { unread_count: 0 };
    return HttpResponse.json(body);
  },
);

const requestCheckIn = http.post<{ patientId: string }>(
  apiUrl('/v1/staff/patients/:patientId/check-in-requests'),
  async ({ params, request }) => {
    await fakeLatency();
    const staff = requireClinician(request);
    if (staff instanceof Response) return staff;
    const badId = invalidUuid(params.patientId, 'patient_id');
    if (badId) return badId;
    const patient = fakePatientsDb.find(params.patientId);
    if (!patient) return apiError(404, NOT_FOUND);
    const refusal = cannotMessage(patient.status);
    if (refusal) return apiError(409, refusal);
    const waiting = fakeMessagesDb
      .thread(patient.id)
      .some((m) => m.kind === 'check_in_request' && m.answered_at === null);
    if (waiting) return apiError(409, 'A check-in is already waiting for an answer.');

    const saved = fakeMessagesDb.add(patient.id, {
      sender: 'staff',
      sender_name: staff.displayName,
      kind: 'check_in_request',
      body: null,
      sent_at: new Date().toISOString(),
      answered_at: null,
    });
    fakeAudit.record(staff, 'check_in.requested', { patientId: patient.id });
    return HttpResponse.json(toWire(saved), { status: 201 });
  },
);

export const messageHandlers = [getInbox, getThread, sendMessage, markRead, requestCheckIn];
export const resetMessageData = () => fakeMessagesDb.reset();
