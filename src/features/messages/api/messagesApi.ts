import { backend, unwrap } from '@/api/client';
import type { BackendSchemas } from '@/api/schemas';
import type { Conversation, Message, MessageThread } from '../model/messages';

/*
 * Messaging endpoints (openapi/backend.json). The only
 * code that knows these paths and shapes. When the Backend builds them, switch
 * `backend` to `backend` here.
 */

export function toMessage(message: BackendSchemas['Message']): Message {
  return {
    id: message.id,
    sender: message.sender,
    senderName: message.sender_name,
    kind: message.kind,
    body: message.body,
    sentAt: new Date(message.sent_at),
    answeredAt: message.answered_at === null ? null : new Date(message.answered_at),
  };
}

const patientPath = (patientId: string) => ({ path: { patient_id: patientId } });

/** GET /v1/staff/inbox */
export async function getInbox(signal?: AbortSignal): Promise<Conversation[]> {
  const data = await unwrap(backend.GET('/v1/staff/inbox', { signal }));
  return data.conversations.map((c) => ({
    patientId: c.patient_id,
    patientName: c.patient_name,
    unreadCount: c.unread_count,
    lastMessage: toMessage(c.last_message),
  }));
}

/** GET /v1/staff/patients/{id}/messages */
export async function getThread(patientId: string, signal?: AbortSignal): Promise<MessageThread> {
  const data = await unwrap(
    backend.GET('/v1/staff/patients/{patient_id}/messages', {
      params: patientPath(patientId),
      signal,
    }),
  );
  return {
    patientId: data.patient_id,
    canMessage: data.can_message,
    messages: data.messages.map(toMessage),
  };
}

/** POST /v1/staff/patients/{id}/messages. The text is sent trimmed. */
export async function sendMessage(patientId: string, body: string): Promise<Message> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/messages', {
      params: patientPath(patientId),
      body: { body: body.trim() },
    }),
  );
  return toMessage(data);
}

/** POST /v1/staff/patients/{id}/messages/read */
export async function markRead(patientId: string): Promise<void> {
  await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/messages/read', {
      params: patientPath(patientId),
    }),
  );
}

/** POST /v1/staff/patients/{id}/check-in-requests */
export async function requestCheckIn(patientId: string): Promise<Message> {
  const data = await unwrap(
    backend.POST('/v1/staff/patients/{patient_id}/check-in-requests', {
      params: patientPath(patientId),
    }),
  );
  return toMessage(data);
}
