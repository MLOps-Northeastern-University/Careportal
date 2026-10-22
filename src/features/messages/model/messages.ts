/**
 * The portal's own message types. Screens use these, never the Backend's shapes,
 * so a change there is absorbed in ../api/mappers.ts.
 */

export type Sender = 'patient' | 'staff';

export interface Message {
  id: string;
  sender: Sender;
  /** As it was when sent. */
  senderName: string;
  /** A text message, or a check-in the care team asked for. */
  kind: 'text' | 'check_in_request';
  /** Null for a check-in request. */
  body: string | null;
  sentAt: Date;
  /** For a check-in request: when the patient answered. Null until then. */
  answeredAt: Date | null;
}

export interface MessageThread {
  patientId: string;
  /** False before the patient enrolls and after monitoring ends. */
  canMessage: boolean;
  /** Oldest first. */
  messages: Message[];
}

/** One patient's conversation, as listed in the inbox. */
export interface Conversation {
  patientId: string;
  patientName: string;
  /** Patient messages the care team hasn't read. */
  unreadCount: number;
  lastMessage: Message;
}

/** The Backend's limit (NewMessage). */
export const MESSAGE_MAX_LENGTH = 1000;

/** A check-in is still waiting for an answer, so another can't be asked for yet. */
export function hasWaitingCheckIn(thread: Pick<MessageThread, 'messages'>): boolean {
  return thread.messages.some((m) => m.kind === 'check_in_request' && m.answeredAt === null);
}

/** One line for the inbox: the text, or what happened. */
export function describeMessage(message: Message): string {
  if (message.kind === 'check_in_request') {
    if (message.answeredAt) return 'Answered a check-in';
    return `${message.senderName} asked for a check-in`;
  }
  return message.body ?? '';
}

/** Total unread across the inbox, for the navigation badge. */
export function unreadTotal(conversations: readonly Conversation[]): number {
  return conversations.reduce((sum, c) => sum + c.unreadCount, 0);
}
